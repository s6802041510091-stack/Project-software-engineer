import type { Tx } from './prisma';

/** ปี พ.ศ. ของวันที่ */
export const beYear = (d = new Date()) => d.getFullYear() + 543;

/**
 * เลขที่เอกสารรูปแบบ PREFIX + ปี พ.ศ. + ลำดับ เช่น RQ2569-0001
 * เวอร์ชันนี้นับจากจำนวนแถวที่มีอยู่ เพียงพอสำหรับช่วงพัฒนา
 * ถ้าขึ้นระบบจริงควรเปลี่ยนเป็น sequence ใน PostgreSQL เพื่อกันเลขซ้ำเมื่อบันทึกพร้อมกัน
 */
export async function nextRequestNo(tx: Tx) {
  const year = beYear();
  const count = await tx.bookingRequest.count({ where: { requestNo: { startsWith: `RQ${year}-` } } });
  return `RQ${year}-${String(count + 1).padStart(4, '0')}`;
}

export async function nextQuoteNo(tx: Tx) {
  const year = beYear();
  const count = await tx.quotation.count({ where: { quoteNo: { startsWith: `QT${year}-` } } });
  return `QT${year}-${String(count + 1).padStart(4, '0')}`;
}
