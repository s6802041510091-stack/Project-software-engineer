import { describe, expect, it } from 'vitest';
import { buildItemLines, splitHours, sumLines } from './pricing.service';

const rule = { id: 1, roomPrice: 8000, overtimeRate: 1500, housekeepingFee: 300, controllerFee: 300 } as never;

describe('splitHours', () => {
  it('ใช้ในเวลา 4 ชั่วโมง = ครึ่งวัน ไม่มีนอกเวลา', () => {
    expect(splitHours('08:00', '12:00')).toEqual({ totalHours: 4, otHours: 0, period: 'HALF_DAY' });
  });
  it('ใช้ 08:00–18:00 = เต็มวัน นอกเวลา 2 ชั่วโมง', () => {
    expect(splitHours('08:00', '18:00')).toMatchObject({ otHours: 2, period: 'FULL_DAY' });
  });
  it('นอกเวลาเศษชั่วโมงปัดขึ้น', () => {
    expect(splitHours('07:30', '16:00').otHours).toBe(1);
  });
  it('เวลาสิ้นสุดก่อนเวลาเริ่มต้องแจ้งผิด', () => {
    expect(() => splitHours('13:00', '09:00')).toThrow();
  });
});

describe('buildItemLines', () => {
  it('มีนอกเวลา: ค่าห้อง + ค่าห้องนอกเวลา + แม่บ้าน + ผู้คุมห้อง', () => {
    const lines = buildItemLines(rule, 'ปฐพี', splitHours('08:00', '18:00'));
    expect(lines.map((l) => l.chargeType)).toEqual(['ROOM', 'OVERTIME', 'HOUSEKEEPING', 'CONTROLLER']);
    expect(sumLines(lines)).toBe(8000 + 2 * 1500 + 2 * 300 + 2 * 300);
  });
  it('ในเวลา: มีแค่ค่าห้อง', () => {
    expect(buildItemLines(rule, 'ปฐพี', splitHours('09:00', '12:00'))).toHaveLength(1);
  });
});
