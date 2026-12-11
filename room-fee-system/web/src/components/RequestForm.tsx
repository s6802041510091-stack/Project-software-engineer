'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { call } from '@/lib/client';
import { CHANNEL, LAYOUT, baht } from '@/lib/labels';
import type { Addon, Line, Org, Room, User } from '@/lib/types';

type ItemRow = { roomId: number; layoutId?: number; useDate: string; startTime: string; endTime: string };
const today = () => new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);

/** ฟอร์มขอใช้ห้อง: หลายห้อง หลายวันได้ ฝ่ายฝึกอบรมใช้บันทึกแทนลูกค้าที่ติดต่อทางโทรศัพท์/หนังสือ */
export function RequestForm({ me, rooms, addons, orgs, initialRoomId }: { me: User; rooms: Room[]; addons: Addon[]; orgs: Org[]; initialRoomId?: number }) {
  const router = useRouter();
  const onBehalf = me.role === 'TRAINING';
  const [head, setHead] = useState({ eventName: '', attendees: 30, orgId: me.orgId ?? orgs[0]?.id, channel: onBehalf ? 'WALK_IN' : 'ONLINE', memoNo: '', contactName: '', contactPhone: '', contactEmail: '', note: '' });
  const [items, setItems] = useState<ItemRow[]>([{ roomId: initialRoomId ?? rooms[0]?.id, useDate: today(), startTime: '08:00', endTime: '16:00' }]);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [estimate, setEstimate] = useState<{ lines: Line[]; total: number; deposit: number } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const org = orgs.find((o) => o.id === Number(head.orgId));
  const customerType = (onBehalf ? org?.orgType : me.org?.orgType) ?? 'EXTERNAL';
  const setH = (k: keyof typeof head) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setHead({ ...head, [k]: e.target.value });
  const setItem = (i: number, patch: Partial<ItemRow>) => setItems(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const addonList = () => Object.entries(qty).filter(([, q]) => q > 0).map(([addonId, q]) => ({ addonId: Number(addonId), qty: q }));

  async function doEstimate() {
    setError('');
    try {
      setEstimate(await call('/pricing/estimate', { customerType, items, addons: addonList() }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function save(submit: boolean) {
    setBusy(true);
    setError('');
    try {
      const body = { ...head, orgId: onBehalf ? Number(head.orgId) : undefined, attendees: Number(head.attendees), items, addons: addonList() };
      const created = await call<{ id: number }>('/requests', body);
      let q = '';
      if (submit) {
        // ร่างถูกบันทึกแล้ว ถ้ายื่นไม่ผ่าน (เช่น ห้องไม่ว่าง) ให้ไปแก้ต่อที่หน้าคำขอ ไม่สร้างร่างซ้ำ
        try {
          await call(`/requests/${created.id}/submit`);
        } catch (e) {
          q = `?error=${encodeURIComponent((e as Error).message)}`;
        }
      }
      router.push(`/requests/${created.id}${q}`);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="cols">
      <div className="stack">
        <div className="card stack">
          <h2>ข้อมูลงาน</h2>
          <label>ชื่องาน / กิจกรรม<input value={head.eventName} onChange={setH('eventName')} placeholder="เช่น อบรมเชิงปฏิบัติการ ..." /></label>
          <label>จำนวนผู้เข้าร่วม<input type="number" min={1} value={head.attendees} onChange={setH('attendees')} /></label>
          {onBehalf ? (
            <>
              <div className="row">
                <label style={{ flex: 2 }}>หน่วยงานผู้ขอ<select value={head.orgId} onChange={setH('orgId')}>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.orgType === 'INTERNAL' ? 'ภายใน' : 'ภายนอก'})</option>)}</select></label>
                <label style={{ flex: 1 }}>ช่องทาง<select value={head.channel} onChange={setH('channel')}>{Object.entries(CHANNEL).filter(([k]) => k !== 'ONLINE').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              </div>
              {head.channel === 'MEMO' && <label>เลขหนังสือ e-สารบรรณ<input value={head.memoNo} onChange={setH('memoNo')} /></label>}
              <div className="row">
                <label>ผู้ติดต่อ<input value={head.contactName} onChange={setH('contactName')} /></label>
                <label>โทรศัพท์<input value={head.contactPhone} onChange={setH('contactPhone')} /></label>
                <label>อีเมล<input type="email" value={head.contactEmail} onChange={setH('contactEmail')} /></label>
              </div>
            </>
          ) : (
            <p className="small muted">ในนาม {me.org?.name} ({customerType === 'INTERNAL' ? 'ภายใน มจพ.' : 'ภายนอก'})</p>
          )}
        </div>

        <div className="card stack">
          <h2>ห้องและวันที่</h2>
          {items.map((it, i) => {
            const room = rooms.find((r) => r.id === Number(it.roomId));
            return (
              <div key={i} className="row">
                <label>ห้อง<select value={it.roomId} onChange={(e) => setItem(i, { roomId: Number(e.target.value), layoutId: undefined })}>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
                <label>รูปแบบ<select value={it.layoutId ?? ''} onChange={(e) => setItem(i, { layoutId: e.target.value ? Number(e.target.value) : undefined })}><option value="">—</option>{room?.layouts.map((l) => <option key={l.id} value={l.id}>{LAYOUT[l.layoutType]} ({l.capacity})</option>)}</select></label>
                <label>วันที่<input type="date" value={it.useDate} onChange={(e) => setItem(i, { useDate: e.target.value })} /></label>
                <label>เริ่ม<input type="time" value={it.startTime} onChange={(e) => setItem(i, { startTime: e.target.value })} /></label>
                <label>ถึง<input type="time" value={it.endTime} onChange={(e) => setItem(i, { endTime: e.target.value })} /></label>
                {items.length > 1 && <button className="danger" onClick={() => setItems(items.filter((_, j) => j !== i))}>ลบ</button>}
              </div>
            );
          })}
          <div><button className="secondary" onClick={() => setItems([...items, { ...items[items.length - 1] }])}>+ เพิ่มวัน / ห้อง</button></div>
        </div>

        <div className="card stack">
          <h2>บริการเสริม</h2>
          {addons.map((a) => (
            <div key={a.id} className="row">
              <label style={{ width: 90 }}>จำนวน<input type="number" min={0} value={qty[a.id] ?? 0} onChange={(e) => setQty({ ...qty, [a.id]: Number(e.target.value) })} /></label>
              <span>{a.name} <span className="small muted">({baht(customerType === 'INTERNAL' ? a.priceInternal : a.priceExternal)} บาท/{a.unit})</span></span>
            </div>
          ))}
          <label>หมายเหตุ<textarea rows={2} value={head.note} onChange={setH('note')} /></label>
        </div>
      </div>

      <div className="card stack" style={{ position: 'sticky', top: 16 }}>
        <h2>สรุปราคา</h2>
        <button className="secondary" onClick={doEstimate}>คำนวณราคา</button>
        {estimate && (
          <>
            <table><tbody>{estimate.lines.map((l, i) => <tr key={i}><td className="small">{l.description}</td><td className="num">{baht(l.amount)}</td></tr>)}</tbody></table>
            <div>รวม <span className="price">{baht(estimate.total)}</span> บาท</div>
            {estimate.deposit > 0 && <div className="small muted">เงินประกัน {baht(estimate.deposit)} บาท</div>}
          </>
        )}
        {error && <div className="error">{error}</div>}
        <button disabled={busy || !head.eventName} onClick={() => save(true)}>ยื่นคำขอ</button>
        <button className="secondary" disabled={busy || !head.eventName} onClick={() => save(false)}>บันทึกร่าง</button>
      </div>
    </div>
  );
}
