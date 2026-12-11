// จุดเชื่อมกับระบบจองห้องเดิม (ดูแลโดยทีมเดิม ใช้ SSO และกันการจองชนอยู่แล้ว)
// ยังไม่มีรายละเอียด API ของระบบเดิม ฟังก์ชันจึงคืนค่าว่างไว้ก่อน
// เมื่อได้ API แล้ว ให้ดึงการจองจากระบบเดิมมาตรวจชนเวลาร่วมกับคำขอในระบบนี้

export type LegacyBooking = { ref: string; roomName: string; date: string; start: string; end: string };

export async function findLegacyBookings(_roomName: string, _date: string): Promise<LegacyBooking[]> {
  return [];
}
