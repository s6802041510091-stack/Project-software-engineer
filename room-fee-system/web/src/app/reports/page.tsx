import { redirect } from 'next/navigation';
import { api, getMe } from '@/lib/api';
import { CUSTOMER, STATUS, baht } from '@/lib/labels';

type Summary = {
  range: { from: string; to: string };
  totalRequests: number;
  byStatus: Record<string, number>;
  byCustomerType: Record<string, number>;
  freeOfCharge: number;
  revenue: number;
  revenueByCustomerType: Record<string, number>;
  revenueByMonth: Record<string, number>;
  roomDays: Record<string, number>;
  survey: { question: string; avg: number | null; responses: number }[];
};

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const me = await getMe();
  if (!me || !['EXECUTIVE', 'TRAINING', 'FINANCE'].includes(me.role)) redirect('/login');
  const sp = await searchParams;
  const q = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();
  const s = await api<Summary>(`/reports/summary${q ? `?${q}` : ''}`);
  const table = (data: Record<string, number>, label: (k: string) => string, money = false) => (
    <table><tbody>{Object.entries(data).sort((a, b) => b[1] - a[1]).map(([k, v]) => <tr key={k}><td>{label(k)}</td><td className="num">{money ? baht(v) : v}</td></tr>)}</tbody></table>
  );

  return (
    <div className="stack">
      <h1>รายงานสำหรับผู้บริหาร</h1>
      <form className="row">
        <label>ตั้งแต่<input type="date" name="from" defaultValue={s.range.from} /></label>
        <label>ถึง<input type="date" name="to" defaultValue={s.range.to} /></label>
        <button className="secondary">ดูรายงาน</button>
      </form>
      <div className="grid">
        <div className="card"><div className="muted small">คำขอทั้งหมด</div><div className="stat">{s.totalRequests}</div></div>
        <div className="card"><div className="muted small">รายได้ (ตามใบเสร็จ)</div><div className="stat">{baht(s.revenue)}</div></div>
        <div className="card"><div className="muted small">ภายใน / ภายนอก</div><div className="stat">{s.byCustomerType.INTERNAL ?? 0} / {s.byCustomerType.EXTERNAL ?? 0}</div></div>
        <div className="card"><div className="muted small">ไม่เก็บค่าบริการ</div><div className="stat">{s.freeOfCharge}</div></div>
      </div>
      <div className="grid">
        <div className="card"><h3>รายได้ตามประเภทผู้ใช้</h3>{table(s.revenueByCustomerType, (k) => CUSTOMER[k] ?? k, true)}</div>
        <div className="card"><h3>รายได้รายเดือน</h3>{table(s.revenueByMonth, (k) => k, true)}</div>
        <div className="card"><h3>จำนวนวันใช้ห้อง</h3>{table(s.roomDays, (k) => k)}</div>
        <div className="card"><h3>คำขอตามสถานะ</h3>{table(s.byStatus, (k) => STATUS[k]?.label ?? k)}</div>
      </div>
      <div className="card">
        <h3>ความพึงพอใจ (เต็ม 5)</h3>
        {s.survey.length === 0 ? <p className="muted small">ยังไม่มีแบบประเมิน</p> : (
          <table><tbody>{s.survey.map((x) => <tr key={x.question}><td>{x.question}</td><td className="num">{x.avg?.toFixed(2)}</td><td className="num small muted">{x.responses} คน</td></tr>)}</tbody></table>
        )}
      </div>
    </div>
  );
}
