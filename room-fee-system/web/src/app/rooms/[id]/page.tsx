import Link from 'next/link';
import { api, getMe } from '@/lib/api';
import { CUSTOMER, LAYOUT, PERIOD, baht } from '@/lib/labels';
import type { Room } from '@/lib/types';
import { Estimator } from '@/components/Estimator';

export default async function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [room, me] = await Promise.all([api<Room>(`/rooms/${id}`), getMe()]);
  return (
    <div className="stack">
      <Link href="/" className="back">← ห้องทั้งหมด</Link>
      <h1>ห้อง{room.name}</h1>
      <p className="muted">
        ชั้น {room.floor}
        {room.children.length > 0 && <> · รวมจากห้อง {room.children.map((c) => c.name).join(' + ')}</>}
        {room.parent && <> · รวมกับห้องอื่นเป็น <Link href={`/rooms/${room.parent.id}`}>{room.parent.name}</Link> ได้</>}
      </p>
      <div className="cols">
        <div className="stack">
          <div className="card">
            <h2>รูปแบบการจัดห้อง</h2>
            <table>
              <thead><tr><th>รูปแบบ</th><th className="num">จำนวนคน</th></tr></thead>
              <tbody>{room.layouts.map((l) => <tr key={l.id}><td>{LAYOUT[l.layoutType]}</td><td className="num">{l.capacity}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="card">
            <h2>อัตราค่าบริการ</h2>
            <table>
              <thead><tr><th>ผู้ใช้</th><th>ช่วง</th><th className="num">ค่าห้อง</th><th className="num">นอกเวลา/ชม.</th><th className="num">เงินประกัน</th></tr></thead>
              <tbody>
                {room.rateRules.map((r) => (
                  <tr key={r.id}>
                    <td>{CUSTOMER[r.customerType]}</td><td>{PERIOD[r.period]}</td>
                    <td className="num">{baht(r.roomPrice)}</td>
                    <td className="num">{baht(Number(r.overtimeRate) + Number(r.housekeepingFee) + Number(r.controllerFee))}</td>
                    <td className="num">{baht(r.depositAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="small muted">เวลาปกติ 08:00–16:00 นอกเวลารวมค่าห้อง แม่บ้าน และผู้คุมห้อง · {room.rateRules[0]?.regulation?.title}</p>
          </div>
        </div>
        <Estimator room={room} defaultType={me?.org?.orgType ?? 'EXTERNAL'} canRequest={!!me && ['REQUESTER', 'TRAINING'].includes(me.role)} />
      </div>
    </div>
  );
}
