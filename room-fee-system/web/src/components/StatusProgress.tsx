// แถบความคืบหน้าของคำขอ เส้นทางหลักเปลี่ยนตามประเภท (ภายนอก/ภายใน/ไม่เก็บเงิน) ตรงกับ Workflow
const STEP_LABEL: Record<string, string> = {
  DRAFT: 'ร่าง', REVIEWING: 'ตรวจห้อง·ราคา', PENDING_APPROVAL: 'อนุมัติ', AWAITING_CUSTOMER: 'ลูกค้ายืนยัน',
  AWAITING_INVOICE: 'ใบแจ้งหนี้', AWAITING_PAYMENT: 'ชำระเงิน', USED: 'ใช้ห้อง', AWAITING_REFUND: 'คืนประกัน', CLOSED: 'ปิดงาน',
};
const STOPPED: Record<string, string> = { ROOM_UNAVAILABLE: 'ห้องไม่ว่าง', REJECTED: 'ไม่อนุมัติ', CANCELLED: 'ยกเลิก' };

export function StatusProgress({ status, external, chargeable, hasDeposit, history }: {
  status: string; external: boolean; chargeable: boolean; hasDeposit: boolean; history: string[];
}) {
  const path = ['DRAFT', 'REVIEWING', 'PENDING_APPROVAL'];
  if (chargeable) {
    if (external) path.push('AWAITING_CUSTOMER');
    path.push('AWAITING_INVOICE', 'AWAITING_PAYMENT');
  }
  path.push('USED');
  if (hasDeposit) path.push('AWAITING_REFUND');
  path.push('CLOSED');

  // สถานะที่ไม่อยู่บนเส้นทาง ให้แสดงที่ขั้นใกล้เคียง
  const alias: Record<string, string> = { SUBMITTED: 'REVIEWING', PAID: 'USED' };
  const stopped = STOPPED[status];
  const at = stopped ? [...history].reverse().map((s) => alias[s] ?? s).find((s) => path.includes(s)) ?? 'DRAFT' : alias[status] ?? status;
  const idx = path.indexOf(at);
  const paidWaitingUse = status === 'PAID';

  return (
    <div className={`progress${stopped ? ' stopped' : ''}`}>
      {path.map((s, i) => {
        const done = i < idx || (status === 'CLOSED' && i === idx);
        const now = i === idx && status !== 'CLOSED';
        return (
          <div key={s} className={`st${done ? ' done' : ''}${now ? ' now' : ''}`}>
            <span className="pip">{done ? '✓' : now && stopped ? '!' : i + 1}</span>
            <span>{now && stopped ? stopped : now && paidWaitingUse ? 'ชำระแล้ว รอใช้ห้อง' : STEP_LABEL[s]}</span>
          </div>
        );
      })}
    </div>
  );
}
