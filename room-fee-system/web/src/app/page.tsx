import Link from 'next/link';
import { api, getMe } from '@/lib/api';
import { CUSTOMER, LAYOUT, baht } from '@/lib/labels';
import type { Room } from '@/lib/types';

const STEPS = [
  { n: 1, tone: 'blue', t: 'เลือกห้องและประเมินราคา', d: 'ดูความจุ รูปแบบการจัด และราคาได้ทันที' },
  { n: 2, tone: 'purple', t: 'ยื่นคำขอออนไลน์', d: 'เจ้าหน้าที่ตรวจห้องและราคาพร้อมกัน แล้วส่งอนุมัติ' },
  { n: 3, tone: 'green', t: 'รับเอกสารและชำระเงิน', d: 'ใบเสนอราคา ใบแจ้งหนี้ ใบเสร็จ อยู่ในคำขอเดียว' },
  { n: 4, tone: 'pink', t: 'ใช้ห้องและประเมิน', d: 'ติดตามสถานะได้ตลอด จนคืนเงินประกัน' },
];

// หน้าสาธารณะ: รายการห้อง ความจุ และราคาเริ่มต้น
export default async function Home() {
  const [rooms, me] = await Promise.all([api<Room[]>('/rooms'), getMe()]);
  const type = me?.org?.orgType ?? 'EXTERNAL';
  const maxCap = Math.max(...rooms.flatMap((r) => r.layouts.map((l) => l.capacity)));
  const canRequest = me && ['REQUESTER', 'TRAINING'].includes(me.role);

  return (
    <div className="stack">
      <section className="hero">
        <h1>จองห้องประชุม ง่าย จบในที่เดียว</h1>
        <p>ดูห้อง เช็กราคา ยื่นคำขอ และติดตามเอกสารการเงินได้ออนไลน์ ไม่ต้องเดินเรื่องหลายจุด</p>
        <div className="row" style={{ alignItems: 'center' }}>
          <Link className="btn" href={canRequest ? '/requests/new' : me ? '/requests' : '/login'}>{canRequest ? 'ขอใช้ห้องเลย' : me ? 'ดูคำขอ' : 'เข้าสู่ระบบเพื่อจอง'}</Link>
          <a className="btn ghost" href="#rooms">ดูห้องทั้งหมด</a>
        </div>
        <div className="hero-stats">
          <div><b>{rooms.length}</b><span>ห้องให้บริการ</span></div>
          <div><b>{maxCap}</b><span>ที่นั่งสูงสุด</span></div>
          <div><b>08:00–16:00</b><span>เวลาทำการปกติ</span></div>
        </div>
      </section>

      <section className="steps">
        {STEPS.map((s) => (
          <div key={s.n} className="card">
            <span className={`icon-dot tone-${s.tone}`}><b>{s.n}</b></span>
            <div><b>{s.t}</b><span className="small muted">{s.d}</span></div>
          </div>
        ))}
      </section>

      <section id="rooms" className="stack">
        <div className="page-head">
          <div>
            <h2 style={{ fontSize: 26, marginBottom: 0 }}>ห้องประชุมและห้องฝึกอบรม</h2>
            <p className="muted small">ราคาเริ่มต้นสำหรับผู้ใช้{CUSTOMER[type]} · ตัวเลขตัวอย่าง ยังไม่ใช่อัตราจริง</p>
          </div>
        </div>
        <div className="grid">
          {rooms.map((r, i) => {
            const prices = r.rateRules.filter((x) => x.customerType === type).map((x) => Number(x.roomPrice));
            const min = prices.length ? Math.min(...prices) : null;
            const max = Math.max(...r.layouts.map((l) => l.capacity));
            return (
              <div key={r.id} className="card room-card">
                <Link href={`/rooms/${r.id}`}>
                  <div className={`room-cover cover-${i % 6}`}>
                    <span className="letter" aria-hidden>{r.name.charAt(0)}</span>
                    <span className="floor">ชั้น {r.floor}</span>
                  </div>
                  <div className="room-body">
                    <h3>{r.name}</h3>
                    <div className="small muted">รองรับสูงสุด {max} คน{r.children.length > 0 && ' · ห้องรวม'}</div>
                    <div className="chips">
                      {r.layouts.map((l) => <span key={l.id} className="badge tone-gray">{LAYOUT[l.layoutType]} {l.capacity}</span>)}
                    </div>
                    <div className="room-foot">
                      <div className="small muted">เริ่มต้น<br /><span className="price">{min === null ? '—' : min === 0 ? 'ฟรี' : baht(min)}</span>{min ? ' บาท' : ''}</div>
                      <span className="badge tone-mint">ดูรายละเอียด →</span>
                    </div>
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
