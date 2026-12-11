import { redirect } from 'next/navigation';
import { api, getMe } from '@/lib/api';
import type { RequestDetail } from '@/lib/types';
import { SurveyForm } from '@/components/SurveyForm';

export default async function SurveyPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me) redirect('/login');
  const { id } = await params;
  const [r, questions] = await Promise.all([
    api<RequestDetail>(`/requests/${id}`),
    api<{ id: number; category: string; questionText: string }[]>('/surveys/questions'),
  ]);
  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <h1>แบบประเมินความพึงพอใจ</h1>
      <p className="muted">{r.requestNo} · {r.eventName}</p>
      {r.surveyResponses.length ? <div className="card">ขอบคุณ คุณทำแบบประเมินนี้แล้ว</div> : <SurveyForm requestId={r.id} questions={questions} />}
    </div>
  );
}
