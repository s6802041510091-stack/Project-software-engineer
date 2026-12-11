'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { call } from '@/lib/client';

export function SurveyForm({ requestId, questions }: { requestId: number; questions: { id: number; category: string; questionText: string }[] }) {
  const router = useRouter();
  const [scores, setScores] = useState<Record<number, number>>({});
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const complete = questions.every((q) => scores[q.id]);

  async function submit() {
    setError('');
    try {
      const answers = questions.map((q, i) => ({ questionId: q.id, score: scores[q.id], comment: i === questions.length - 1 && comment ? comment : undefined }));
      await call(`/surveys/requests/${requestId}`, { answers });
      router.push(`/requests/${requestId}`);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="card stack">
      {questions.map((q) => (
        <div key={q.id}>
          <div>{q.questionText} <span className="small muted">({q.category})</span></div>
          <div className="score">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} className={scores[q.id] === n ? '' : 'secondary'} onClick={() => setScores({ ...scores, [q.id]: n })}>{n}</button>
            ))}
          </div>
        </div>
      ))}
      <label>ข้อเสนอแนะ<textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
      {error && <div className="error">{error}</div>}
      <button disabled={!complete} onClick={submit}>ส่งแบบประเมิน</button>
    </div>
  );
}
