// ข้อความภาษาไทยและสีของสถานะ/บทบาท ใช้ร่วมกันทุกหน้า

export const STATUS: Record<string, { label: string; tone: string }> = {
  DRAFT: { label: 'ร่าง', tone: 'gray' },
  SUBMITTED: { label: 'ยื่นแล้ว', tone: 'blue' },
  REVIEWING: { label: 'ตรวจห้อง·ราคา', tone: 'orange' },
  PENDING_APPROVAL: { label: 'รออนุมัติ', tone: 'purple' },
  AWAITING_CUSTOMER: { label: 'รอลูกค้ายืนยัน', tone: 'blue' },
  AWAITING_INVOICE: { label: 'รอใบแจ้งหนี้', tone: 'green' },
  AWAITING_PAYMENT: { label: 'รอชำระ', tone: 'green' },
  PAID: { label: 'ชำระแล้ว', tone: 'green' },
  USED: { label: 'ใช้ห้องแล้ว', tone: 'orange' },
  AWAITING_REFUND: { label: 'รอคืนประกัน', tone: 'green' },
  CLOSED: { label: 'ปิดงาน', tone: 'pink' },
  ROOM_UNAVAILABLE: { label: 'ห้องไม่ว่าง', tone: 'red' },
  REJECTED: { label: 'ไม่อนุมัติ', tone: 'red' },
  CANCELLED: { label: 'ยกเลิก', tone: 'gray' },
};

export const ROLE: Record<string, string> = {
  REQUESTER: 'ผู้ขอใช้ห้อง',
  BUILDING: 'งานอาคาร',
  TRAINING: 'ฝ่ายฝึกอบรม',
  APPROVER: 'ผู้อนุมัติ',
  FINANCE: 'การเงิน',
  EXECUTIVE: 'ผู้บริหาร',
};

// สีประจำบทบาท ตรงกับสีใน Workflow
export const ROLE_TONE: Record<string, string> = {
  REQUESTER: 'blue',
  BUILDING: 'orange',
  TRAINING: 'pink',
  APPROVER: 'purple',
  FINANCE: 'green',
  EXECUTIVE: 'mint',
};

export const LAYOUT: Record<string, string> = {
  MEETING: 'ประชุม',
  CLASSROOM: 'ห้องเรียน',
  THEATER: 'เธียเตอร์',
  GROUP: 'กลุ่มย่อย',
  BANQUET: 'จัดเลี้ยง',
};

export const CUSTOMER: Record<string, string> = { INTERNAL: 'ภายใน มจพ.', EXTERNAL: 'ภายนอก' };
export const PERIOD: Record<string, string> = { HALF_DAY: 'ครึ่งวัน', FULL_DAY: 'เต็มวัน' };
export const CHANNEL: Record<string, string> = { ONLINE: 'ออนไลน์', WALK_IN: 'walk-in / โทรศัพท์', MEMO: 'หนังสือ e-สารบรรณ' };
export const DECISION: Record<string, string> = { PENDING: 'รอพิจารณา', APPROVED: 'อนุมัติ', REJECTED: 'ไม่อนุมัติ', RETURNED: 'ส่งกลับแก้' };
export const DEPOSIT: Record<string, string> = { HELD: 'ถือไว้', WAIVED: 'ยกเว้น', REFUNDED: 'คืนแล้ว', DEDUCTED: 'หักแล้ว' };

export const baht = (n: number | string) => Number(n).toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const thDate = (d: string) => new Date(d).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' });
export const thDateTime = (d: string) => new Date(d).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
