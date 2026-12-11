import { Router } from 'express';
import { Channel, Prisma, RequestStatus as S, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { HttpError, idParam, parse } from '../../lib/http';
import { nextRequestNo } from '../../lib/docNo';
import { me, requireRole, requireUser } from '../../middleware/auth';
import { addonSchema, itemSchema } from '../pricing/pricing.routes';
import { notifyRoles } from '../../lib/notify';
import { TRANSITIONS } from './status';
import {
  assertCanView, changeStatus, closeRequest, confirmPrice, confirmRoom, isOwner, loadRequest, recordUsage, requestInclude, submitRequest,
} from './requests.service';

export const requestsRouter = Router();
requestsRouter.use(requireUser);

const createSchema = z.object({
  eventName: z.string().min(1),
  attendees: z.coerce.number().int().positive(),
  orgId: z.coerce.number().int().positive().optional(), // ฝ่ายฝึกอบรมบันทึกแทนต้องระบุ
  channel: z.enum(Channel).default(Channel.ONLINE),
  memoNo: z.string().optional(),
  contactName: z.string().optional(),
  contactPhone: z.string().optional(),
  contactEmail: z.email().optional().or(z.literal('')),
  note: z.string().optional(),
  items: z.array(itemSchema).min(1),
  addons: z.array(addonSchema).default([]),
});

/** รายการคำขอ: ผู้ขอเห็นของตัวเอง เจ้าหน้าที่เห็นทั้งหมด */
requestsRouter.get('/', async (req, res) => {
  const u = me(req);
  const status = req.query.status ? (String(req.query.status).split(',') as S[]) : undefined;
  const where: Prisma.BookingRequestWhereInput = {
    ...(status ? { status: { in: status } } : {}),
    ...(u.role === Role.REQUESTER || req.query.scope === 'mine' ? { OR: [{ requesterId: u.id }, { createdById: u.id }] } : {}),
  };
  const rows = await prisma.bookingRequest.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: { org: true, items: { include: { room: { select: { name: true } } }, orderBy: { useDate: 'asc' } }, chargeLines: { select: { amount: true } } },
  });
  res.json(rows);
});

requestsRouter.get('/:id', async (req, res) => {
  const r = await loadRequest(prisma, idParam(req));
  assertCanView(me(req), r);
  res.json({ ...r, nextStatuses: TRANSITIONS[r.status] });
});

/** สร้างคำขอแบบร่าง */
requestsRouter.post('/', async (req, res) => {
  const u = me(req);
  const body = parse(createSchema, req.body);
  const onBehalf = u.role === Role.TRAINING;
  const orgId = onBehalf ? body.orgId : u.orgId;
  if (!orgId) throw new HttpError(400, 'ต้องระบุหน่วยงานผู้ขอ');

  const created = await prisma.$transaction(async (tx) => {
    const addonPrices = await tx.addon.findMany({ where: { id: { in: body.addons.map((a) => a.addonId) } } });
    const org = await tx.organization.findUniqueOrThrow({ where: { id: orgId } });
    return tx.bookingRequest.create({
      data: {
        requestNo: await nextRequestNo(tx),
        requesterId: onBehalf ? undefined : u.id,
        createdById: u.id,
        orgId,
        channel: onBehalf ? body.channel : Channel.ONLINE,
        memoNo: body.memoNo,
        eventName: body.eventName,
        attendees: body.attendees,
        contactName: body.contactName,
        contactPhone: body.contactPhone,
        contactEmail: body.contactEmail || undefined,
        note: body.note,
        items: {
          create: body.items.map((i) => ({ roomId: i.roomId, layoutId: i.layoutId, useDate: new Date(i.useDate), startTime: i.startTime, endTime: i.endTime })),
        },
        addons: {
          create: body.addons.map((a) => {
            const p = addonPrices.find((x) => x.id === a.addonId);
            if (!p) throw new HttpError(404, `ไม่พบบริการเสริม ${a.addonId}`);
            return { addonId: a.addonId, qty: a.qty, unitPrice: org.orgType === 'INTERNAL' ? p.priceInternal : p.priceExternal };
          }),
        },
        statusLogs: { create: { toStatus: S.DRAFT, changedById: u.id, note: onBehalf ? `บันทึกแทน (${body.channel})` : undefined } },
      },
    });
  });
  res.status(201).json(created);
});

/** ยื่นคำขอ */
requestsRouter.post('/:id/submit', async (req, res) => {
  const u = me(req);
  await prisma.$transaction(async (tx) => {
    const r = await loadRequest(tx, idParam(req));
    if (!isOwner(u, r)) throw new HttpError(403, 'ยื่นได้เฉพาะผู้สร้างคำขอ');
    await submitRequest(tx, r, u);
  });
  res.json(await loadRequest(prisma, idParam(req)));
});

/** งานอาคาร: ยืนยันห้องว่าง หรือแจ้งห้องไม่ว่าง */
requestsRouter.post('/:id/confirm-room', requireRole(Role.BUILDING), async (req, res) => {
  const body = parse(z.object({ available: z.boolean(), note: z.string().optional() }), req.body);
  await prisma.$transaction(async (tx) => confirmRoom(tx, await loadRequest(tx, idParam(req)), me(req), body.available, body.note));
  res.json(await loadRequest(prisma, idParam(req)));
});

/** ฝ่ายฝึกอบรม: ตรวจ/ปรับราคา เลือกเก็บหรือไม่เก็บเงิน และยกเว้นเงินประกัน */
requestsRouter.post('/:id/confirm-price', requireRole(Role.TRAINING), async (req, res) => {
  const body = parse(
    z.object({
      isChargeable: z.boolean(),
      waiveDeposit: z.boolean().default(false),
      discount: z.object({ amount: z.coerce.number().nonnegative(), description: z.string().min(1) }).optional(),
      note: z.string().optional(),
    }),
    req.body,
  );
  await prisma.$transaction(async (tx) => confirmPrice(tx, await loadRequest(tx, idParam(req)), me(req), body));
  res.json(await loadRequest(prisma, idParam(req)));
});

/** ลูกค้าภายนอกยืนยันใบเสนอราคา (แนบไฟล์ที่เซ็นแล้ว) */
requestsRouter.post('/:id/customer-confirm', async (req, res) => {
  const u = me(req);
  const body = parse(z.object({ signedFile: z.string().optional() }), req.body);
  await prisma.$transaction(async (tx) => {
    const r = await loadRequest(tx, idParam(req));
    if (!isOwner(u, r) && u.role !== Role.TRAINING) throw new HttpError(403, 'ไม่มีสิทธิ์ยืนยันแทนลูกค้า');
    const q = r.quotations[0];
    if (!q) throw new HttpError(409, 'ยังไม่มีใบเสนอราคา');
    await tx.quotation.update({ where: { id: q.id }, data: { confirmedAt: new Date(), signedFile: body.signedFile } });
    await changeStatus(tx, r, S.AWAITING_INVOICE, u, 'ลูกค้ายืนยันใบเสนอราคา');
    notifyRoles([Role.FINANCE], `ออกใบแจ้งหนี้ ${r.requestNo}`, r.id);
  });
  res.json(await loadRequest(prisma, idParam(req)));
});

/** งานอาคาร: บันทึกเวลาใช้จริง */
requestsRouter.post('/:id/usage', requireRole(Role.BUILDING), async (req, res) => {
  const t = z.string().regex(/^\d{2}:\d{2}$/);
  const body = parse(z.object({ items: z.array(z.object({ itemId: z.number().int(), actualStart: t, actualEnd: t })).min(1) }), req.body);
  await prisma.$transaction(async (tx) => recordUsage(tx, await loadRequest(tx, idParam(req)), me(req), body.items));
  res.json(await loadRequest(prisma, idParam(req)));
});

/** ปิดงาน (หรือส่งไปรอคืนเงินประกัน) */
requestsRouter.post('/:id/close', requireRole(Role.TRAINING, Role.FINANCE), async (req, res) => {
  await prisma.$transaction(async (tx) => closeRequest(tx, await loadRequest(tx, idParam(req)), me(req)));
  res.json(await loadRequest(prisma, idParam(req)));
});

/** ยกเลิกคำขอ ทำได้ก่อนชำระเงิน */
requestsRouter.post('/:id/cancel', async (req, res) => {
  const u = me(req);
  const body = parse(z.object({ reason: z.string().optional() }), req.body ?? {});
  await prisma.$transaction(async (tx) => {
    const r = await loadRequest(tx, idParam(req));
    if (!isOwner(u, r) && u.role !== Role.TRAINING) throw new HttpError(403, 'ยกเลิกได้เฉพาะผู้ขอหรือฝ่ายฝึกอบรม');
    await changeStatus(tx, r, S.CANCELLED, u, body.reason);
  });
  res.json(await loadRequest(prisma, idParam(req)));
});
