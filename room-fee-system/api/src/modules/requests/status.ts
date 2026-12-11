import { RequestStatus as S } from '@prisma/client';
import { HttpError } from '../../lib/http';

/**
 * เส้นทางสถานะที่อนุญาต ตรงกับแผนภาพสถานะในหน้า Workflow
 * ใครกดได้และเงื่อนไขอื่น ๆ ตรวจใน requests.service.ts
 */
export const TRANSITIONS: Record<S, S[]> = {
  DRAFT: [S.SUBMITTED, S.CANCELLED],
  SUBMITTED: [S.REVIEWING, S.ROOM_UNAVAILABLE, S.CANCELLED],
  REVIEWING: [S.PENDING_APPROVAL, S.ROOM_UNAVAILABLE, S.CANCELLED],
  PENDING_APPROVAL: [
    S.AWAITING_CUSTOMER, // ภายนอก: ลูกค้าเซ็นใบเสนอราคา
    S.AWAITING_INVOICE, // ภายใน: ส่งการเงินเลย
    S.USED, // ไม่เก็บเงิน: อนุมัติครบแล้วใช้ห้องได้เลย
    S.REVIEWING, // ผู้อนุมัติส่งกลับให้แก้
    S.REJECTED,
    S.CANCELLED,
  ],
  AWAITING_CUSTOMER: [S.AWAITING_INVOICE, S.CANCELLED],
  AWAITING_INVOICE: [S.AWAITING_PAYMENT, S.CANCELLED],
  AWAITING_PAYMENT: [S.PAID, S.CANCELLED],
  PAID: [S.USED],
  USED: [S.AWAITING_REFUND, S.CLOSED],
  AWAITING_REFUND: [S.CLOSED],
  CLOSED: [],
  ROOM_UNAVAILABLE: [],
  REJECTED: [],
  CANCELLED: [],
};

/** สถานะที่ยังถือว่าจองห้องอยู่ (ใช้ตรวจการจองชน) */
export const HOLDS_ROOM: S[] = [
  S.SUBMITTED, S.REVIEWING, S.PENDING_APPROVAL, S.AWAITING_CUSTOMER,
  S.AWAITING_INVOICE, S.AWAITING_PAYMENT, S.PAID, S.USED, S.AWAITING_REFUND,
];

export const canTransition = (from: S, to: S) => TRANSITIONS[from].includes(to);

export function assertTransition(from: S, to: S) {
  if (!canTransition(from, to)) throw new HttpError(409, `เปลี่ยนสถานะจาก ${from} เป็น ${to} ไม่ได้`);
}
