import { api } from '@/lib/api';
import { ROLE, ROLE_TONE } from '@/lib/labels';
import type { User } from '@/lib/types';
import { devLogin } from '../actions';

const ROLE_DESC: Record<string, string> = {
  REQUESTER: 'ดูห้อง ยื่นคำขอ ยืนยันใบเสนอราคา ทำแบบประเมิน',
  BUILDING: 'ยืนยันห้องว่าง บันทึกเวลาใช้จริง',
  TRAINING: 'ตรวจราคา บันทึกคำขอแทน ปิดงาน',
  APPROVER: 'อนุมัติคำขอตามลำดับสาย',
  FINANCE: 'ใบแจ้งหนี้ ใบเสร็จ คืนเงินประกัน',
  EXECUTIVE: 'ดูรายงานรายได้และการใช้ห้อง',
};

// หน้าเลือกผู้ใช้ตัวอย่าง ใช้ทดสอบแต่ละบทบาทระหว่างพัฒนา (แทนที่ด้วย SSO ภายหลัง)
export default async function LoginPage() {
  const users = await api<User[]>('/auth/dev-users');
  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>เข้าสู่ระบบ</h1>
          <p className="muted">เลือกบทบาทเพื่อดูหน้าจอของแต่ละคน</p>
        </div>
        <span className="note">โหมดพัฒนา · ระบบจริงเข้าสู่ระบบด้วย SSO ของมหาวิทยาลัย</span>
      </div>
      <div className="grid">
        {users.map((u) => (
          <form key={u.id} action={devLogin} className="card role-card">
            <input type="hidden" name="userId" value={u.id} />
            <div className="top">
              <span className={`avatar tone-${ROLE_TONE[u.role]}`}>{(u.position ?? ROLE[u.role]).charAt(0)}</span>
              <div>
                <h3>{u.position ?? ROLE[u.role]}</h3>
                <div className="small muted">{u.org?.name}</div>
              </div>
            </div>
            <p className="small muted">{ROLE_DESC[u.role]}</p>
            <button className="secondary block">เข้าใช้ระบบ</button>
          </form>
        ))}
      </div>
    </div>
  );
}
