import { redirect } from 'next/navigation';
import { api, getMe } from '@/lib/api';
import type { Addon, Org, Room } from '@/lib/types';
import { RequestForm } from '@/components/RequestForm';

export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ room?: string }> }) {
  const me = await getMe();
  if (!me) redirect('/login');
  const [rooms, addons, orgs] = await Promise.all([api<Room[]>('/rooms'), api<Addon[]>('/addons'), api<Org[]>('/organizations')]);
  const { room } = await searchParams;
  return (
    <div className="stack">
      <h1>{me.role === 'TRAINING' ? 'บันทึกคำขอแทนผู้ขอ' : 'ขอใช้ห้อง'}</h1>
      <RequestForm me={me} rooms={rooms} addons={addons} orgs={orgs} initialRoomId={room ? Number(room) : undefined} />
    </div>
  );
}
