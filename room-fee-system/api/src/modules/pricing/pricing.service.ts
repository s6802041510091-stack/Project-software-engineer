import { ChargeType, CustomerType, RatePeriod, type RateRule } from '@prisma/client';
import { HALF_DAY_MAX_HOURS, NORMAL_END, NORMAL_START } from '../../config/workflow';
import { HttpError } from '../../lib/http';
import type { Tx } from '../../lib/prisma';

export type LineDraft = {
  chargeType: ChargeType;
  description: string;
  qty: number;
  unitPrice: number;
  amount: number;
  ruleId?: number;
  itemIndex?: number; // ลำดับของ item ใน request เพื่อผูก itemId ตอนบันทึก
  isAdjustment?: boolean;
};

export type ItemInput = { roomId: number; useDate: string | Date; startTime: string; endTime: string };
export type AddonInput = { addonId: number; qty: number };

// ---------- ส่วนคำนวณล้วน ไม่แตะฐานข้อมูล (มี unit test) ----------

export const toMin = (t: string) => {
  const m = /^(\d{2}):(\d{2})$/.exec(t);
  if (!m) throw new HttpError(400, `รูปแบบเวลา ${t} ไม่ถูกต้อง ต้องเป็น HH:MM`);
  return Number(m[1]) * 60 + Number(m[2]);
};

/** แยกชั่วโมงในเวลาและนอกเวลา แล้วเลือกช่วงราคา ครึ่งวัน/เต็มวัน */
export function splitHours(start: string, end: string) {
  const s = toMin(start);
  const e = toMin(end);
  if (e <= s) throw new HttpError(400, 'เวลาสิ้นสุดต้องหลังเวลาเริ่ม');
  const inMin = Math.max(0, Math.min(e, NORMAL_END) - Math.max(s, NORMAL_START));
  const totalHours = (e - s) / 60;
  return {
    totalHours,
    otHours: Math.ceil((e - s - inMin) / 60), // นอกเวลาปัดขึ้นเป็นชั่วโมง
    period: totalHours <= HALF_DAY_MAX_HOURS ? RatePeriod.HALF_DAY : RatePeriod.FULL_DAY,
  };
}

type RulePrices = Pick<RateRule, 'id' | 'roomPrice' | 'overtimeRate' | 'housekeepingFee' | 'controllerFee'>;
const n = (d: { toString(): string } | number) => Number(d);

const line = (chargeType: ChargeType, description: string, qty: number, unitPrice: number, extra: Partial<LineDraft> = {}): LineDraft => ({
  chargeType, description, qty, unitPrice, amount: Math.round(qty * unitPrice * 100) / 100, ...extra,
});

/** ค่าห้องหนึ่งวัน: ค่าห้องตามช่วง + ค่าห้อง/แม่บ้าน/ผู้คุมห้องตามชั่วโมงนอกเวลา */
export function buildItemLines(rule: RulePrices, label: string, split: ReturnType<typeof splitHours>, itemIndex?: number): LineDraft[] {
  const base = { ruleId: rule.id, itemIndex };
  const periodLabel = split.period === RatePeriod.HALF_DAY ? 'ครึ่งวัน' : 'เต็มวัน';
  const lines = [line(ChargeType.ROOM, `ค่าห้อง ${label} (${periodLabel})`, 1, n(rule.roomPrice), base)];
  if (split.otHours > 0) {
    lines.push(line(ChargeType.OVERTIME, `ค่าห้องนอกเวลา ${label}`, split.otHours, n(rule.overtimeRate), base));
    if (n(rule.housekeepingFee) > 0) lines.push(line(ChargeType.HOUSEKEEPING, `ค่าแม่บ้านนอกเวลา ${label}`, split.otHours, n(rule.housekeepingFee), base));
    if (n(rule.controllerFee) > 0) lines.push(line(ChargeType.CONTROLLER, `ค่าผู้คุมห้องนอกเวลา ${label}`, split.otHours, n(rule.controllerFee), base));
  }
  return lines.filter((l) => l.amount !== 0 || l.chargeType === ChargeType.ROOM);
}

export const sumLines = (lines: { amount: number | { toString(): string } }[]) =>
  Math.round(lines.reduce((s, l) => s + n(l.amount), 0) * 100) / 100;

// ---------- ส่วนที่อ่านฐานข้อมูล ----------

export async function findRule(tx: Tx, roomId: number, customerType: CustomerType, period: RatePeriod, date: Date) {
  return tx.rateRule.findFirst({
    where: {
      roomId, customerType, period,
      effectiveFrom: { lte: date },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: date } }],
    },
    orderBy: { effectiveFrom: 'desc' },
  });
}

const thaiDate = (d: Date) => d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' });

/** คิดราคาทั้งคำขอ: คืนรายการคิดเงิน ยอดรวม และเงินประกันที่ต้องเก็บ */
export async function priceRequest(tx: Tx, customerType: CustomerType, items: ItemInput[], addons: AddonInput[] = []) {
  const lines: LineDraft[] = [];
  let deposit = 0;
  for (const [i, it] of items.entries()) {
    const date = new Date(it.useDate);
    const room = await tx.room.findUnique({ where: { id: it.roomId } });
    if (!room) throw new HttpError(404, `ไม่พบห้อง id ${it.roomId}`);
    const split = splitHours(it.startTime, it.endTime);
    const rule = await findRule(tx, room.id, customerType, split.period, date);
    if (!rule) throw new HttpError(422, `ยังไม่มีอัตราค่าบริการของห้อง${room.name} สำหรับวันที่ ${thaiDate(date)}`);
    lines.push(...buildItemLines(rule, `${room.name} ${thaiDate(date)}`, split, i));
    deposit = Math.max(deposit, n(rule.depositAmount)); // เก็บเงินประกันครั้งเดียวต่อคำขอ
  }
  for (const a of addons) {
    const addon = await tx.addon.findUnique({ where: { id: a.addonId } });
    if (!addon) throw new HttpError(404, `ไม่พบบริการเสริม id ${a.addonId}`);
    const price = customerType === CustomerType.INTERNAL ? addon.priceInternal : addon.priceExternal;
    lines.push(line(ChargeType.ADDON, `${addon.name} (${addon.unit})`, a.qty, n(price)));
  }
  return { lines, total: sumLines(lines), deposit };
}
