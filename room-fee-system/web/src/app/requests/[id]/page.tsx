import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ApiError, api, getMe } from '@/lib/api';
import { CHANNEL, DECISION, DEPOSIT, LAYOUT, STATUS, baht, thDate, thDateTime } from '@/lib/labels';
import type { RequestDetail } from '@/lib/types';
import { StatusBadge } from '@/components/StatusBadge';
import { ActionPanel } from '@/components/ActionPanel';
import { StatusProgress } from '@/components/StatusProgress';

export default async function RequestPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const me = await getMe();
  if (!me) redirect('/login');
  const { id } = await params;
  const { error } = await searchParams;
  const r = await api<RequestDetail>(`/requests/${id}`).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });
  const total = r.chargeLines.reduce((s, l) => s + Number(l.amount), 0);

  return (
    <div className="stack">
      <Link href="/requests" className="back">← คำขอทั้งหมด</Link>
      <div className="card stack">
        <div className="page-head">
          <div>
            <div className="chips" style={{ margin: '0 0 8px' }}>
              <span className="badge tone-solid">{r.requestNo}</span>
              <span className={`badge tone-${r.org.orgType === 'INTERNAL' ? 'pink' : 'blue'}`}>{r.org.orgType === 'INTERNAL' ? 'ภายใน' : 'ภายนอก'}</span>
              {!r.isChargeable && <span className="badge tone-green">ไม่เก็บค่าบริการ</span>}
            </div>
            <h1 style={{ marginBottom: 4 }}>{r.eventName}</h1>
            <div className="muted small">{r.org.name} · {r.attendees} คน · {CHANNEL[r.channel]}{r.memoNo && ` เลขที่ ${r.memoNo}`}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <StatusBadge status={r.status} />
            {r.isChargeable && total > 0 && <div className="price" style={{ marginTop: 6 }}>{baht(total)} <span className="small muted">บาท</span></div>}
          </div>
        </div>
        <StatusProgress
          status={r.status}
          external={r.org.orgType === 'EXTERNAL'}
          chargeable={r.isChargeable}
          hasDeposit={!!r.deposit && r.deposit.status !== 'WAIVED'}
          history={r.statusLogs.map((l) => l.toStatus)}
        />
      </div>
      {error && <div className="error">ยื่นคำขอไม่สำเร็จ: {error} — คำขอถูกบันทึกเป็นร่างไว้แล้ว</div>}

      <div className="cols">
        <div className="stack">
          <div className="card">
            <h2>ห้องและวันที่</h2>
            <table>
              <thead><tr><th>วันที่</th><th>ห้อง</th><th>เวลาที่ขอ</th><th>ใช้จริง</th></tr></thead>
              <tbody>
                {r.items.map((i) => (
                  <tr key={i.id}>
                    <td>{thDate(i.useDate)}</td>
                    <td>{i.room.name}{i.layout && <span className="small muted"> · {LAYOUT[i.layout.layoutType]}</span>}</td>
                    <td>{i.startTime}–{i.endTime}</td>
                    <td>{i.actualStart ? `${i.actualStart}–${i.actualEnd}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h2>รายการคิดเงิน</h2>
            {!r.isChargeable ? <p className="muted">ไม่เก็บค่าบริการ</p> : r.chargeLines.length === 0 ? <p className="muted">ยังไม่ได้คิดราคา (คิดเมื่อยื่นคำขอ)</p> : (
              <table>
                <thead><tr><th>รายการ</th><th className="num">จำนวน</th><th className="num">ราคา</th><th className="num">รวม</th></tr></thead>
                <tbody>
                  {r.chargeLines.map((l) => (
                    <tr key={l.id}>
                      <td>{l.description}{l.isAdjustment && <span className="badge tone-orange" style={{ marginLeft: 6 }}>ส่วนต่าง</span>}</td>
                      <td className="num">{Number(l.qty)}</td><td className="num">{baht(l.unitPrice)}</td><td className="num">{baht(l.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><td colSpan={3}>รวม</td><td className="num">{baht(total)}</td></tr></tfoot>
              </table>
            )}
            {r.deposit && <p className="small">เงินประกัน {baht(r.deposit.amount)} บาท · <span className="muted">{DEPOSIT[r.deposit.status]}</span></p>}
          </div>

          {r.approvalSteps.length > 0 && (
            <div className="card">
              <h2>สายอนุมัติ</h2>
              <table>
                <tbody>
                  {r.approvalSteps.map((s) => (
                    <tr key={s.id}>
                      <td>{s.seq}. {s.approverRole}</td>
                      <td><span className={`badge tone-${s.decision === 'APPROVED' ? 'green' : s.decision === 'PENDING' ? 'gray' : 'red'}`}>{DECISION[s.decision]}</span></td>
                      <td className="small muted">{s.approver?.fullName} {s.decidedAt && thDateTime(s.decidedAt)} {s.comment}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(r.quotations.length > 0 || r.invoices.length > 0) && (
            <div className="card">
              <h2>เอกสาร</h2>
              <table>
                <tbody>
                  {r.quotations.map((q) => (
                    <tr key={`q${q.id}`}><td>ใบเสนอราคา {q.quoteNo} (ฉบับที่ {q.version})</td><td className="num">{baht(q.total)}</td><td className="small">{q.confirmedAt ? 'ลูกค้ายืนยันแล้ว' : '—'} {q.signedFile && <a href={q.signedFile}>ไฟล์</a>}</td></tr>
                  ))}
                  {r.invoices.map((inv) => (
                    <tr key={`i${inv.id}`}>
                      <td>ใบแจ้งหนี้ {inv.invoiceNo}{inv.isSupplementary && ' (เพิ่มเติม)'}</td><td className="num">{baht(inv.amount)}</td>
                      <td className="small">{inv.file && <a href={inv.file}>ไฟล์</a>} {inv.receipts.map((rc) => <div key={rc.id}>ใบเสร็จ {rc.receiptNo} {baht(rc.amount)} บาท {rc.file && <a href={rc.file}>ไฟล์</a>}</div>)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="stack">
          <ActionPanel r={r} me={me} />
          <div className="card">
            <h2>ประวัติ</h2>
            <ul className="timeline">
              {r.statusLogs.map((l) => (
                <li key={l.id}>
                  <b>{l.fromStatus === l.toStatus ? 'บันทึก' : STATUS[l.toStatus]?.label}</b> <span className="muted">{thDateTime(l.changedAt)}</span>
                  <div className="muted">{l.changedBy?.fullName ?? 'ระบบ'}{l.note && ` · ${l.note}`}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
