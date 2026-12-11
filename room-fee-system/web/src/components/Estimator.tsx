'use client';
import { useState } from 'react';
import Link from 'next/link';
import { call } from '@/lib/client';
import { baht } from '@/lib/labels';
import type { Line, Room } from '@/lib/types';

type Estimate = { lines: Line[]; total: number; deposit: number };

/** ประเมินราคาจากหน้าห้อง (ไม่ต้องเข้าสู่ระบบ) */
export function Estimator({ room, defaultType, canRequest }: { room: Room; defaultType: string; canRequest: boolean }) {
  const [form, setForm] = useState({ customerType: defaultType, useDate: new Date().toISOString().slice(0, 10), startTime: '08:00', endTime: '16:00' });
  const [result, setResult] = useState<Estimate | null>(null);
  const [error, setError] = useState('');
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  async function estimate() {
    setError('');
    try {
      setResult(await call<Estimate>('/pricing/estimate', { customerType: form.customerType, items: [{ roomId: room.id, useDate: form.useDate, startTime: form.startTime, endTime: form.endTime }] }));
    } catch (e) {
      setError((e as Error).message);
      setResult(null);
    }
  }

  return (
    <div className="card stack">
      <h2>ประเมินราคา</h2>
      <label>ผู้ใช้<select value={form.customerType} onChange={set('customerType')}><option value="INTERNAL">ภายใน มจพ.</option><option value="EXTERNAL">ภายนอก</option></select></label>
      <label>วันที่<input type="date" value={form.useDate} onChange={set('useDate')} /></label>
      <div className="row">
        <label>เริ่ม<input type="time" value={form.startTime} onChange={set('startTime')} /></label>
        <label>ถึง<input type="time" value={form.endTime} onChange={set('endTime')} /></label>
      </div>
      <button onClick={estimate}>คำนวณ</button>
      {error && <div className="error">{error}</div>}
      {result && (
        <div>
          <table>
            <tbody>{result.lines.map((l, i) => <tr key={i}><td>{l.description}</td><td className="num">{baht(l.amount)}</td></tr>)}</tbody>
          </table>
          <p>รวม <span className="price">{baht(result.total)}</span> บาท</p>
          {result.deposit > 0 && <p className="small muted">เงินประกัน {baht(result.deposit)} บาท (ได้คืนหลังใช้ห้อง)</p>}
        </div>
      )}
      {canRequest ? <Link className="btn secondary" href={`/requests/new?room=${room.id}`}>ขอใช้ห้องนี้</Link> : <p className="small muted"><Link href="/login">เข้าสู่ระบบ</Link> เพื่อยื่นคำขอ</p>}
    </div>
  );
}
