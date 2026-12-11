'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { call } from '@/lib/client';

export function ApprovalButtons({ stepId }: { stepId: number }) {
  const router = useRouter();
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function decide(decision: 'APPROVED' | 'REJECTED' | 'RETURNED') {
    setBusy(true);
    setError('');
    try {
      await call(`/approvals/${stepId}/decide`, { decision, comment: comment || undefined });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="row">
      <label style={{ flex: 1 }}>ความเห็น<input value={comment} onChange={(e) => setComment(e.target.value)} /></label>
      <button disabled={busy} onClick={() => decide('APPROVED')}>อนุมัติ</button>
      <button className="secondary" disabled={busy || !comment} onClick={() => decide('RETURNED')} title="ต้องใส่ความเห็น">ส่งกลับแก้</button>
      <button className="danger" disabled={busy || !comment} onClick={() => decide('REJECTED')} title="ต้องใส่ความเห็น">ไม่อนุมัติ</button>
      {error && <div className="error" style={{ width: '100%' }}>{error}</div>}
    </div>
  );
}
