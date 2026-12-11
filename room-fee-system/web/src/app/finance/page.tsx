import Link from 'next/link';
import { redirect } from 'next/navigation';
import { api, getMe } from '@/lib/api';
import { DEPOSIT, baht } from '@/lib/labels';
import type { RequestDetail } from '@/lib/types';
import { StatusBadge } from '@/components/StatusBadge';

type Row = Pick<RequestDetail, 'id' | 'requestNo' | 'eventName' | 'status' | 'org' | 'chargeLines' | 'invoices' | 'deposit'>;

const SECTIONS = [
  { status: 'AWAITING_INVOICE', title: 'รอออกใบแจ้งหนี้' },
  { status: 'AWAITING_PAYMENT', title: 'รอรับชำระ / แนบใบเสร็จ' },
  { status: 'USED', title: 'ใช้ห้องแล้ว รอปิดงาน' },
  { status: 'AWAITING_REFUND', title: 'รอคืนเงินประกัน' },
];

export default async function FinancePage() {
  const me = await getMe();
  if (!me || !['FINANCE', 'TRAINING'].includes(me.role)) redirect('/login');
  const rows = await api<Row[]>('/finance/queue');
  return (
    <div className="stack">
      <h1>งานการเงิน</h1>
      {SECTIONS.map((sec) => {
        const list = rows.filter((r) => r.status === sec.status);
        return (
          <div key={sec.status} className="card">
            <h2>{sec.title} <span className="badge tone-gray">{list.length}</span></h2>
            {list.length === 0 ? <p className="muted small">ไม่มีรายการ</p> : (
              <table>
                <thead><tr><th>เลขที่</th><th>งาน</th><th>หน่วยงาน</th><th className="num">ยอด</th><th>เงินประกัน</th><th></th></tr></thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.id}>
                      <td><Link href={`/requests/${r.id}`}>{r.requestNo}</Link></td>
                      <td>{r.eventName}</td>
                      <td className="small">{r.org.name}</td>
                      <td className="num">{baht(r.chargeLines.reduce((s, l) => s + Number(l.amount), 0))}</td>
                      <td className="small">{r.deposit ? `${baht(r.deposit.amount)} ${DEPOSIT[r.deposit.status]}` : '—'}</td>
                      <td><StatusBadge status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );
      })}
    </div>
  );
}
