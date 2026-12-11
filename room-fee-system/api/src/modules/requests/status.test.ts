import { describe, expect, it } from 'vitest';
import { RequestStatus as S } from '@prisma/client';
import { TRANSITIONS, canTransition } from './status';

describe('state machine ของคำขอ', () => {
  it('ทุกสถานะมีในตาราง', () => {
    expect(Object.keys(TRANSITIONS).sort()).toEqual(Object.values(S).sort());
  });
  it('ยกเลิกได้ก่อนชำระเงินเท่านั้น', () => {
    expect(canTransition(S.AWAITING_PAYMENT, S.CANCELLED)).toBe(true);
    expect(canTransition(S.PAID, S.CANCELLED)).toBe(false);
  });
  it('สถานะปลายทางไปต่อไม่ได้', () => {
    for (const s of [S.CLOSED, S.REJECTED, S.CANCELLED, S.ROOM_UNAVAILABLE]) expect(TRANSITIONS[s]).toEqual([]);
  });
  it('ไม่เก็บเงินข้ามจากรออนุมัติไปใช้ห้องแล้วได้', () => {
    expect(canTransition(S.PENDING_APPROVAL, S.USED)).toBe(true);
  });
});
