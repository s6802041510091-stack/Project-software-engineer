import Link from 'next/link';
import { redirect } from 'next/navigation';
import { api, getMe } from '@/lib/api';
import { CUSTOMER, baht, thDate } from '@/lib/labels';
import type { RequestRow } from '@/lib/types';
import { ApprovalButtons } from '@/components/ApprovalButtons';

type Step = { id: number; seq: number; approverRole: string; request: RequestRow & { attendees: number } };

export default async function ApprovalsPage() {
  const me = await getMe();
  if (!me || me.role !== 'APPROVER') redirect('/login');
  const steps = await api<Step[]>('/approvals/pending');
  return (
    <div className="stack">
      <h1>รออนุมัติ</h1>
      <p className="muted">คำขอที่ถึงคิวของ{me.position}</p>
      {steps.length === 0 && <div className="card empty"><div className="big">🎉</div>ไม่มีคำขอรออนุมัติ</div>}
      {steps.map((s) => {
        const r = s.request;
        return (
          <div key={s.id} className="card stack">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div>
                <h3><Link href={`/requests/${r.id}`}>{r.requestNo}</Link> {r.eventName}</h3>
                <div className="small muted">
                  {r.org.name} ({CUSTOMER[r.org.orgType]}) · {r.items.map((i) => `${i.room.name} ${thDate(i.useDate)}`).join(', ')}
                </div>
              </div>
              <div className="price">{r.isChargeable ? `${baht(r.chargeLines.reduce((a, l) => a + Number(l.amount), 0))} บาท` : 'ไม่เก็บเงิน'}</div>
            </div>
            <ApprovalButtons stepId={s.id} />
          </div>
        );
      })}
    </div>
  );
}
