import { ChargeType, CustomerType, DepositStatus, Prisma, RequestStatus as S, Role, type User } from '@prisma/client';
import { APPROVAL_CHAIN } from '../../config/workflow';
import { nextQuoteNo } from '../../lib/docNo';
import { HttpError } from '../../lib/http';
import { notifyRoles, notifyUsers } from '../../lib/notify';
import { prisma, type Tx } from '../../lib/prisma';
import { findLegacyBookings } from '../../integrations/legacyBooking';
import { buildItemLines, findRule, priceRequest, splitHours, sumLines, toMin, type LineDraft } from '../pricing/pricing.service';
import { HOLDS_ROOM, assertTransition } from './status';

/** ข้อมูลคำขอแบบเต็มสำหรับหน้า detail */
export const requestInclude = {
  org: true,
  requester: { select: { id: true, fullName: true, email: true, phone: true } },
  createdBy: { select: { id: true, fullName: true } },
  items: { include: { room: true, layout: true }, orderBy: [{ useDate: 'asc' }, { startTime: 'asc' }] },
  addons: { include: { addon: true } },
  chargeLines: { orderBy: { id: 'asc' } },
  approvalSteps: { include: { approver: { select: { id: true, fullName: true } } }, orderBy: { seq: 'asc' } },
  statusLogs: { include: { changedBy: { select: { id: true, fullName: true } } }, orderBy: { changedAt: 'asc' } },
  quotations: { orderBy: { version: 'desc' } },
  invoices: { include: { receipts: true }, orderBy: { issuedAt: 'asc' } },
  deposit: true,
  surveyResponses: { select: { id: true } },
} satisfies Prisma.BookingRequestInclude;

export type FullRequest = Prisma.BookingRequestGetPayload<{ include: typeof requestInclude }>;

export async function loadRequest(tx: Tx, id: number) {
  const r = await tx.bookingRequest.findUnique({ where: { id }, include: requestInclude });
  if (!r) throw new HttpError(404, 'ไม่พบคำขอ');
  return r;
}

/** เปลี่ยนสถานะพร้อมบันทึกประวัติ ทุกการเปลี่ยนสถานะต้องผ่านฟังก์ชันนี้ */
export async function changeStatus(tx: Tx, r: { id: number; status: S }, to: S, by: User | null, note?: string) {
  assertTransition(r.status, to);
  await tx.bookingRequest.update({ where: { id: r.id }, data: { status: to } });
  await tx.statusLog.create({ data: { requestId: r.id, fromStatus: r.status, toStatus: to, changedById: by?.id, note } });
  r.status = to;
}

const isStaff = (u: User) => u.role !== Role.REQUESTER;
export const isOwner = (u: User, r: { requesterId: number | null; createdById: number | null }) =>
  r.requesterId === u.id || r.createdById === u.id;

export function assertCanView(u: User, r: FullRequest) {
  if (!isStaff(u) && !isOwner(u, r)) throw new HttpError(403, 'ไม่มีสิทธิ์ดูคำขอนี้');
}

// ---------- ตรวจห้องว่าง ----------

const overlaps = (a: { startTime: string; endTime: string }, b: { startTime: string; endTime: string }) =>
  toMin(a.startTime) < toMin(b.endTime) && toMin(b.startTime) < toMin(a.endTime);

/** หาการจองที่ชนกัน รวมห้องรวม/ห้องย่อย (จอง ธารา+อัคนี จะชนกับ ธารา และ อัคนี) */
export async function findConflicts(tx: Tx, requestId: number, items: FullRequest['items']) {
  const conflicts: string[] = [];
  for (const it of items) {
    const children = await tx.room.findMany({ where: { parentRoomId: it.roomId }, select: { id: true } });
    const related = [it.roomId, ...(it.room.parentRoomId ? [it.room.parentRoomId] : []), ...children.map((c) => c.id)];
    const others = await tx.requestItem.findMany({
      where: { roomId: { in: related }, useDate: it.useDate, requestId: { not: requestId }, request: { status: { in: HOLDS_ROOM } } },
      include: { request: { select: { requestNo: true } }, room: { select: { name: true } } },
    });
    for (const o of others.filter((o) => overlaps(o, it))) {
      conflicts.push(`${o.room.name} ${o.startTime}–${o.endTime} ชนกับคำขอ ${o.request.requestNo}`);
    }
    const legacy = await findLegacyBookings(it.room.name, it.useDate.toISOString().slice(0, 10));
    for (const l of legacy.filter((l) => overlaps({ startTime: l.start, endTime: l.end }, it))) {
      conflicts.push(`${l.roomName} ${l.start}–${l.end} ชนกับระบบจองเดิม ${l.ref}`);
    }
  }
  return conflicts;
}

// ---------- คิดราคาและบันทึกรายการคิดเงิน ----------

const customerTypeOf = (r: FullRequest) => r.org.orgType;

async function saveLines(tx: Tx, r: FullRequest, lines: LineDraft[]) {
  await tx.chargeLine.createMany({
    data: lines.map(({ itemIndex, ...l }) => ({
      ...l,
      requestId: r.id,
      itemId: itemIndex !== undefined ? r.items[itemIndex]?.id : undefined,
    })),
  });
}

/** คิดราคาใหม่ทั้งหมด (ยกเว้นรายการส่วนต่างที่เพิ่มทีหลัง) */
export async function repriceRequest(tx: Tx, r: FullRequest) {
  const priced = await priceRequest(
    tx,
    customerTypeOf(r),
    r.items,
    r.addons.map((a) => ({ addonId: a.addonId, qty: a.qty })),
  );
  await tx.chargeLine.deleteMany({ where: { requestId: r.id, isAdjustment: false } });
  await saveLines(tx, r, priced.lines);
  return priced;
}

// ---------- ขั้นตอนตาม workflow ----------

/** ผู้ขอ (หรือฝ่ายฝึกอบรมที่บันทึกแทน) ยื่นคำขอ: ตรวจห้องว่าง คิดราคา แล้วแจ้งงานอาคารและฝ่ายฝึกอบรมพร้อมกัน */
export async function submitRequest(tx: Tx, r: FullRequest, by: User) {
  if (!r.items.length) throw new HttpError(422, 'ต้องเลือกห้องและวันที่อย่างน้อยหนึ่งรายการ');
  const conflicts = await findConflicts(tx, r.id, r.items);
  if (conflicts.length) throw new HttpError(409, `ห้องไม่ว่าง: ${conflicts.join(', ')}`);
  await repriceRequest(tx, r);
  await changeStatus(tx, r, S.SUBMITTED, by);
  await changeStatus(tx, r, S.REVIEWING, null, 'ระบบตรวจห้องว่างและคิดราคาแล้ว');
  notifyRoles([Role.BUILDING, Role.TRAINING], `คำขอใหม่ ${r.requestNo}: ${r.eventName}`, r.id, 'งานอาคารยืนยันห้อง และฝ่ายฝึกอบรมตรวจราคา ทำพร้อมกันได้');
}

/** หลังทั้งงานอาคารและฝ่ายฝึกอบรมยืนยันแล้ว: ออกใบเสนอราคา สร้างสายอนุมัติ และส่งอนุมัติ */
export async function advanceIfReviewed(tx: Tx, id: number, by: User) {
  const r = await loadRequest(tx, id);
  if (r.status !== S.REVIEWING || !r.roomConfirmedAt || !r.priceCheckedAt) return;

  const chain = APPROVAL_CHAIN[customerTypeOf(r)];
  await tx.approvalStep.deleteMany({ where: { requestId: r.id } });
  await tx.approvalStep.createMany({ data: chain.map((role, i) => ({ requestId: r.id, seq: i + 1, approverRole: role })) });

  if (r.isChargeable) {
    await tx.quotation.create({
      data: { requestId: r.id, quoteNo: await nextQuoteNo(tx), version: r.quotations.length + 1, total: sumLines(r.chargeLines) },
    });
  }
  await changeStatus(tx, r, S.PENDING_APPROVAL, by, 'ตรวจห้องและราคาครบ ส่งอนุมัติ');
  notifyApprover(chain[0], r);
}

export function notifyApprover(position: string, r: { id: number; requestNo: string; eventName: string }) {
  // ใช้ prisma ตัวหลัก ไม่ใช่ tx เพราะคำสั่งนี้ทำงานต่อหลัง transaction ปิดไปแล้ว
  void prisma.user
    .findMany({ where: { role: Role.APPROVER, position }, select: { email: true } })
    .then((us) => notifyUsers(us.map((u) => u.email), `รออนุมัติ ${r.requestNo}: ${r.eventName}`, r.id))
    .catch((e) => console.error('[notify]', e));
}

export async function confirmRoom(tx: Tx, r: FullRequest, by: User, available: boolean, note?: string) {
  if (r.status !== S.REVIEWING) throw new HttpError(409, 'คำขอไม่ได้อยู่ในขั้นตรวจห้อง');
  if (!available) {
    await changeStatus(tx, r, S.ROOM_UNAVAILABLE, by, note);
    notifyUsers([r.requester?.email, r.contactEmail], `ห้องไม่ว่าง ${r.requestNo}`, r.id, note);
    return;
  }
  await tx.bookingRequest.update({ where: { id: r.id }, data: { roomConfirmedAt: new Date() } });
  await tx.statusLog.create({ data: { requestId: r.id, fromStatus: r.status, toStatus: r.status, changedById: by.id, note: note ?? 'งานอาคารยืนยันห้องว่าง' } });
  await advanceIfReviewed(tx, r.id, by);
}

export async function confirmPrice(
  tx: Tx,
  r: FullRequest,
  by: User,
  opt: { isChargeable: boolean; waiveDeposit: boolean; discount?: { amount: number; description: string }; note?: string },
) {
  if (r.status !== S.REVIEWING) throw new HttpError(409, 'คำขอไม่ได้อยู่ในขั้นตรวจราคา');
  const priced = await repriceRequest(tx, r);
  if (!opt.isChargeable) {
    await tx.chargeLine.deleteMany({ where: { requestId: r.id } });
  } else if (opt.discount && opt.discount.amount > 0) {
    await tx.chargeLine.create({
      data: { requestId: r.id, chargeType: ChargeType.DISCOUNT, description: opt.discount.description, qty: 1, unitPrice: -opt.discount.amount, amount: -opt.discount.amount },
    });
  }
  // เงินประกัน: ภายในอาจยกเว้นด้วยหนังสือ (?)
  await tx.deposit.deleteMany({ where: { requestId: r.id } });
  if (opt.isChargeable && priced.deposit > 0) {
    await tx.deposit.create({ data: { requestId: r.id, amount: priced.deposit, status: opt.waiveDeposit ? DepositStatus.WAIVED : DepositStatus.HELD } });
  }
  await tx.bookingRequest.update({ where: { id: r.id }, data: { isChargeable: opt.isChargeable, priceCheckedAt: new Date() } });
  await tx.statusLog.create({ data: { requestId: r.id, fromStatus: r.status, toStatus: r.status, changedById: by.id, note: opt.note ?? 'ฝ่ายฝึกอบรมตรวจราคาแล้ว' } });
  await advanceIfReviewed(tx, r.id, by);
}

/** ผลอนุมัติขั้นสุดท้ายแยกเป็นสามทาง ตาม workflow */
export async function afterFullyApproved(tx: Tx, r: FullRequest) {
  if (!r.isChargeable) {
    notifyUsers([r.requester?.email, r.contactEmail], `อนุมัติแล้ว ${r.requestNo} (ไม่เก็บค่าบริการ)`, r.id);
    notifyRoles([Role.BUILDING], `อนุมัติแล้ว เตรียมห้อง ${r.requestNo}`, r.id);
    return; // อยู่ที่ PENDING_APPROVAL จนงานอาคารบันทึกการใช้จริง -> USED
  }
  if (customerTypeOf(r) === CustomerType.EXTERNAL) {
    await changeStatus(tx, r, S.AWAITING_CUSTOMER, null, 'อนุมัติครบ ส่งใบเสนอราคาให้ลูกค้า');
    notifyUsers([r.requester?.email, r.contactEmail], `ใบเสนอราคา ${r.requestNo} รอยืนยัน`, r.id);
  } else {
    await changeStatus(tx, r, S.AWAITING_INVOICE, null, 'อนุมัติครบ ส่งการเงิน');
    notifyRoles([Role.FINANCE], `ออกใบแจ้งหนี้ ${r.requestNo}`, r.id);
  }
}

export const allApproved = (r: FullRequest) => r.approvalSteps.length > 0 && r.approvalSteps.every((s) => s.decision === 'APPROVED');

/** งานอาคารบันทึกเวลาใช้จริง: ถ้าเกินเวลาที่ขอ เพิ่มรายการส่วนต่าง */
export async function recordUsage(tx: Tx, r: FullRequest, by: User, actual: { itemId: number; actualStart: string; actualEnd: string }[]) {
  const freeAndApproved = r.status === S.PENDING_APPROVAL && !r.isChargeable && allApproved(r);
  if (r.status !== S.PAID && !freeAndApproved) throw new HttpError(409, 'บันทึกการใช้จริงได้หลังชำระเงิน หรือหลังอนุมัติครบกรณีไม่เก็บเงิน');

  const extra: LineDraft[] = [];
  for (const a of actual) {
    const it = r.items.find((i) => i.id === a.itemId);
    if (!it) throw new HttpError(400, `ไม่พบรายการ ${a.itemId} ในคำขอนี้`);
    await tx.requestItem.update({ where: { id: it.id }, data: { actualStart: a.actualStart, actualEnd: a.actualEnd } });
    if (!r.isChargeable) continue;
    const planned = splitHours(it.startTime, it.endTime);
    const used = splitHours(a.actualStart, a.actualEnd);
    const moreOt = used.otHours - planned.otHours;
    if (moreOt > 0) {
      const rule = await findRule(tx, it.roomId, customerTypeOf(r), planned.period, it.useDate);
      if (rule) {
        const lines = buildItemLines(rule, `${it.room.name} (ใช้เกินเวลา)`, { ...planned, otHours: moreOt }).filter((l) => l.chargeType !== ChargeType.ROOM);
        extra.push(...lines.map((l) => ({ ...l, isAdjustment: true, itemIndex: r.items.indexOf(it) })));
      }
    }
  }
  if (extra.length) await saveLines(tx, r, extra);
  await changeStatus(tx, r, S.USED, by, extra.length ? `ใช้เกินเวลา ส่วนต่าง ${sumLines(extra)} บาท ต้องออกใบแจ้งหนี้เพิ่ม` : 'บันทึกการใช้ห้องจริงแล้ว');
  notifyUsers([r.requester?.email, r.contactEmail], `ขอบคุณที่ใช้บริการ ${r.requestNo} — ทำแบบประเมิน`, r.id);
  if (extra.length) notifyRoles([Role.FINANCE], `ส่วนต่างค่าบริการ ${r.requestNo}`, r.id);
}

/** ปิดงานหลังใช้ห้อง: ถ้ามีเงินประกันที่ยังไม่คืน ไปรอคืนประกันก่อน */
export async function closeRequest(tx: Tx, r: FullRequest, by: User) {
  if (r.status === S.USED && r.deposit?.status === DepositStatus.HELD) {
    await changeStatus(tx, r, S.AWAITING_REFUND, by, 'รอคืนเงินประกัน');
    notifyRoles([Role.FINANCE], `คืนเงินประกัน ${r.requestNo}`, r.id);
    return;
  }
  if (r.status === S.AWAITING_REFUND && r.deposit?.status === DepositStatus.HELD) throw new HttpError(409, 'ยังไม่ได้คืนเงินประกัน');
  await changeStatus(tx, r, S.CLOSED, by);
}
