import { STATUS } from '@/lib/labels';

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, tone: 'gray' };
  return <span className={`badge dot tone-${s.tone}`}>{s.label}</span>;
}
