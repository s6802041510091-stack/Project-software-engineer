'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { call, uploadFile } from '@/lib/client';
import type { RequestDetail, User } from '@/lib/types';

/** ปุ่มที่ผู้ใช้กดได้ ณ สถานะปัจจุบัน — สิทธิ์จริงตรวจซ้ำที่ API ทุกครั้ง */
export function ActionPanel({ r, me }: { r: RequestDetail; me: User }) {
  const router = useRouter();
  const pathname = usePathname();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState<Record<string, string | boolean>>({ isChargeable: true, waiveDeposit: false });
  const [file, setFile] = useState<File | null>(null);
  const [usage, setUsage] = useState(Object.fromEntries(r.items.map((i) => [i.id, { s: i.startTime, e: i.endTime }])));

  const owner = r.requesterId === me.id || r.createdById === me.id;
  const role = me.role;
  const S = r.status;
  const allApproved = r.approvalSteps.length > 0 && r.approvalSteps.every((s) => s.decision === 'APPROVED');
  const mainInvoice = r.invoices.find((i) => !i.isSupplementary);
  const val = (k: string) => String(f[k] ?? '');
  const input = (k: string, label: string, type = 'text') => (
    <label>{label}<input type={type} value={val(k)} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  );
  const fileInput = <label>แนบไฟล์ (PDF/รูป)<input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>;

  async function run(path: string, body?: (filePath?: string) => unknown) {
    setBusy(true);
    setError('');
    try {
      const fp = file ? await uploadFile(file) : undefined;
      await call(path, body ? body(fp) : {});
      setFile(null);
      router.replace(pathname);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const blocks: React.ReactNode[] = [];

  if (owner && S === 'DRAFT') {
    blocks.push(<button key="submit" disabled={busy} onClick={() => run(`/requests/${r.id}/submit`)}>ยื่นคำขอ</button>);
  }
  if (role === 'BUILDING' && S === 'REVIEWING' && !r.roomConfirmedAt) {
    blocks.push(
      <div key="room" className="stack">
        <b>งานอาคาร: ตรวจห้อง</b>
        {input('roomNote', 'หมายเหตุ')}
        <div className="row">
          <button disabled={busy} onClick={() => run(`/requests/${r.id}/confirm-room`, () => ({ available: true, note: val('roomNote') || undefined }))}>ห้องว่าง ยืนยัน</button>
          <button className="danger" disabled={busy} onClick={() => run(`/requests/${r.id}/confirm-room`, () => ({ available: false, note: val('roomNote') || 'ห้องไม่ว่าง' }))}>ห้องไม่ว่าง</button>
        </div>
      </div>,
    );
  }
  if (role === 'TRAINING' && S === 'REVIEWING' && !r.priceCheckedAt) {
    blocks.push(
      <div key="price" className="stack">
        <b>ฝ่ายฝึกอบรม: ตรวจราคา</b>
        <label className="check"><input type="checkbox" checked={!!f.isChargeable} onChange={(e) => setF({ ...f, isChargeable: e.target.checked })} />เก็บค่าบริการ</label>
        <label className="check"><input type="checkbox" checked={!!f.waiveDeposit} onChange={(e) => setF({ ...f, waiveDeposit: e.target.checked })} />ยกเว้นเงินประกัน (มีหนังสือ)</label>
        {f.isChargeable && <div className="row">{input('discount', 'ส่วนลด (บาท)', 'number')}{input('discountNote', 'เหตุผลส่วนลด')}</div>}
        <button disabled={busy} onClick={() => run(`/requests/${r.id}/confirm-price`, () => ({
          isChargeable: !!f.isChargeable,
          waiveDeposit: !!f.waiveDeposit,
          discount: Number(val('discount')) > 0 ? { amount: Number(val('discount')), description: val('discountNote') || 'ส่วนลด' } : undefined,
        }))}>ยืนยันราคา</button>
      </div>,
    );
  }
  if (S === 'REVIEWING') {
    blocks.push(
      <p key="rv" className="small muted">
        งานอาคาร {r.roomConfirmedAt ? '✓ ยืนยันห้องแล้ว' : '… รอยืนยันห้อง'} · ฝ่ายฝึกอบรม {r.priceCheckedAt ? '✓ ตรวจราคาแล้ว' : '… รอตรวจราคา'}
      </p>,
    );
  }
  if (S === 'PENDING_APPROVAL' && !allApproved) {
    blocks.push(<p key="pa" className="small muted">รอ {r.approvalSteps.find((s) => s.decision === 'PENDING')?.approverRole} พิจารณา{role === 'APPROVER' && <> — <Link href="/approvals">ไปหน้ารออนุมัติ</Link></>}</p>);
  }
  if ((owner || role === 'TRAINING') && S === 'AWAITING_CUSTOMER') {
    blocks.push(
      <div key="cust" className="stack">
        <b>ยืนยันใบเสนอราคา</b>
        {fileInput}
        <button disabled={busy} onClick={() => run(`/requests/${r.id}/customer-confirm`, (fp) => ({ signedFile: fp }))}>ยืนยันยอดตามใบเสนอราคา</button>
      </div>,
    );
  }
  if (role === 'FINANCE' && S === 'AWAITING_INVOICE') {
    blocks.push(
      <div key="inv" className="stack">
        <b>การเงิน: แนบใบแจ้งหนี้</b>
        {input('invoiceNo', 'เลขที่ใบแจ้งหนี้')}
        {input('invoiceAmount', 'ยอด (บาท)', 'number')}
        {fileInput}
        <button disabled={busy || !val('invoiceNo')} onClick={() => run(`/finance/requests/${r.id}/invoices`, (fp) => ({ invoiceNo: val('invoiceNo'), amount: Number(val('invoiceAmount') || r.quotations[0]?.total || 0), file: fp }))}>บันทึกใบแจ้งหนี้</button>
      </div>,
    );
  }
  if (['FINANCE', 'TRAINING'].includes(role) && S === 'AWAITING_PAYMENT' && mainInvoice) {
    blocks.push(
      <div key="rc" className="stack">
        <b>บันทึกใบเสร็จ</b>
        {input('receiptNo', 'เลขที่ใบเสร็จ')}
        <div className="row">{input('receiptAmount', 'ยอด (บาท)', 'number')}{input('paidAt', 'วันที่ชำระ', 'date')}</div>
        {fileInput}
        <button disabled={busy || !val('receiptNo') || !val('paidAt')} onClick={() => run(`/finance/invoices/${mainInvoice.id}/receipts`, (fp) => ({ receiptNo: val('receiptNo'), amount: Number(val('receiptAmount') || mainInvoice.amount), paidAt: val('paidAt'), file: fp }))}>บันทึกใบเสร็จ</button>
      </div>,
    );
  }
  if (role === 'BUILDING' && (S === 'PAID' || (S === 'PENDING_APPROVAL' && !r.isChargeable && allApproved))) {
    blocks.push(
      <div key="use" className="stack">
        <b>งานอาคาร: บันทึกเวลาใช้จริง</b>
        {r.items.map((i) => (
          <div key={i.id} className="row">
            <span className="small" style={{ width: '100%' }}>{i.room.name} {i.useDate.slice(0, 10)}</span>
            <label>เริ่ม<input type="time" value={usage[i.id].s} onChange={(e) => setUsage({ ...usage, [i.id]: { ...usage[i.id], s: e.target.value } })} /></label>
            <label>ถึง<input type="time" value={usage[i.id].e} onChange={(e) => setUsage({ ...usage, [i.id]: { ...usage[i.id], e: e.target.value } })} /></label>
          </div>
        ))}
        <button disabled={busy} onClick={() => run(`/requests/${r.id}/usage`, () => ({ items: r.items.map((i) => ({ itemId: i.id, actualStart: usage[i.id].s, actualEnd: usage[i.id].e })) }))}>บันทึกการใช้จริง</button>
      </div>,
    );
  }
  if (role === 'FINANCE' && ['USED', 'AWAITING_REFUND', 'CLOSED'].includes(S) && r.chargeLines.some((l) => l.isAdjustment)) {
    blocks.push(
      <div key="sup" className="stack">
        <b>ใบแจ้งหนี้เพิ่มเติม (ส่วนต่าง)</b>
        {input('supNo', 'เลขที่ใบแจ้งหนี้')}
        {input('supAmount', 'ยอด (บาท)', 'number')}
        <button className="secondary" disabled={busy || !val('supNo')} onClick={() => run(`/finance/requests/${r.id}/invoices`, (fp) => ({ invoiceNo: val('supNo'), amount: Number(val('supAmount')), file: fp, isSupplementary: true }))}>บันทึก</button>
      </div>,
    );
  }
  if (owner && ['USED', 'AWAITING_REFUND', 'CLOSED'].includes(S) && r.surveyResponses.length === 0) {
    blocks.push(<Link key="sv" className="btn" href={`/survey/${r.id}`}>ทำแบบประเมินความพึงพอใจ</Link>);
  }
  if (['TRAINING', 'FINANCE'].includes(role) && S === 'USED') {
    blocks.push(<button key="close" className="secondary" disabled={busy} onClick={() => run(`/requests/${r.id}/close`)}>{r.deposit?.status === 'HELD' ? 'ส่งคืนเงินประกัน' : 'ปิดงาน'}</button>);
  }
  if (role === 'FINANCE' && S === 'AWAITING_REFUND') {
    blocks.push(
      <div key="dep" className="row">
        <button disabled={busy} onClick={() => run(`/finance/requests/${r.id}/deposit`, () => ({ status: 'REFUNDED' }))}>คืนเงินประกันแล้ว</button>
        <button className="secondary" disabled={busy} onClick={() => run(`/finance/requests/${r.id}/deposit`, () => ({ status: 'DEDUCTED' }))}>หักเงินประกัน</button>
      </div>,
    );
  }
  if ((owner || role === 'TRAINING') && r.nextStatuses.includes('CANCELLED')) {
    blocks.push(<button key="cancel" className="danger" disabled={busy} onClick={() => confirm('ยกเลิกคำขอนี้?') && run(`/requests/${r.id}/cancel`, () => ({ reason: 'ผู้ขอยกเลิก' }))}>ยกเลิกคำขอ</button>);
  }

  return (
    <div className="card stack">
      <h2>ขั้นตอนถัดไป</h2>
      {blocks.length ? blocks : <p className="muted small">ไม่มีสิ่งที่คุณต้องทำในขั้นนี้</p>}
      {error && <div className="error">{error}</div>}
    </div>
  );
}
