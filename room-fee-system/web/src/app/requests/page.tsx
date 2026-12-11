import Link from 'next/link';
import { redirect } from 'next/navigation';
import { api, getMe } from '@/lib/api';
import { STATUS, baht, thDate } from '@/lib/labels';
import type { RequestRow } from '@/lib/types';
import { StatusBadge } from '@/components/StatusBadge';

// งานที่แต่ละบทบาทต้องดูเป็นอันดับแรก
const FOCUS: Record<string, string> = {
  BUILDING: 'REVIEWING,PAID,PENDING_APPROVAL',
  TRAINING: 'REVIEWING,AWAITING_CUSTOMER,USED',
};

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const me = await getMe();
  if (!me) redirect('/login');
  const sp = await searchParams;
  const status = sp.status ?? FOCUS[me.role] ?? '';
  const rows = await api<RequestRow[]>(`/requests${status ? `?status=${status}` : ''}`);

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>{me.role === 'REQUESTER' ? 'คำขอของฉัน' : 'คำขอใช้ห้อง'}</h1>
        {['REQUESTER', 'TRAINING'].includes(me.role) && <Link className="btn" href="/requests/new">+ ขอใช้ห้อง</Link>}
      </div>
      <div className="chips">
        <Link className={`badge ${!status ? 'tone-mint' : 'tone-gray'}`} href="/requests?status=">ทั้งหมด</Link>
        {FOCUS[me.role] && <Link className={`badge ${status === FOCUS[me.role] ? 'tone-mint' : 'tone-gray'}`} href={`/requests?status=${FOCUS[me.role]}`}>งานของฉัน</Link>}
        {Object.entries(STATUS).map(([k, v]) => (
          <Link key={k} className={`badge ${status === k ? 'tone-mint' : 'tone-gray'}`} href={`/requests?status=${k}`}>{v.label}</Link>
        ))}
      </div>
      <div className="card">
        {rows.length === 0 ? <div className="empty"><div className="big">🗂️</div>ยังไม่มีคำขอในสถานะนี้</div> : (
          <table>
            <thead><tr><th>เลขที่</th><th>งาน</th><th>หน่วยงาน</th><th>ห้อง / วันที่</th><th className="num">ยอด</th><th>สถานะ</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/requests/${r.id}`}>{r.requestNo}</Link></td>
                  <td>{r.eventName}</td>
                  <td className="small">{r.org.name}</td>
                  <td className="small">{r.items.map((i) => `${i.room.name} ${thDate(i.useDate)}`).join(', ')}</td>
                  <td className="num">{r.isChargeable ? baht(r.chargeLines.reduce((s, l) => s + Number(l.amount), 0)) : 'ไม่เก็บ'}</td>
                  <td><StatusBadge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
