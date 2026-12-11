import type { Metadata } from 'next';
import Link from 'next/link';
import { getMe } from '@/lib/api';
import { ROLE, ROLE_TONE } from '@/lib/labels';
import { Nav } from '@/components/Nav';
import { logout } from './actions';
import './globals.css';

export const metadata: Metadata = { title: 'ระบบห้องประชุม อุทยานเทคโนโลยี มจพ.' };

// เมนูตามบทบาท
const MENU: { href: string; label: string; roles?: string[] }[] = [
  { href: '/', label: 'ห้องประชุม' },
  { href: '/requests', label: 'คำขอ', roles: ['REQUESTER', 'BUILDING', 'TRAINING', 'FINANCE', 'APPROVER', 'EXECUTIVE'] },
  { href: '/requests/new', label: 'ขอใช้ห้อง', roles: ['REQUESTER', 'TRAINING'] },
  { href: '/approvals', label: 'รออนุมัติ', roles: ['APPROVER'] },
  { href: '/finance', label: 'การเงิน', roles: ['FINANCE', 'TRAINING'] },
  { href: '/reports', label: 'รายงาน', roles: ['EXECUTIVE', 'TRAINING', 'FINANCE'] },
];

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  return (
    <html lang="th">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Prompt:wght@500;600&family=IBM+Plex+Sans+Thai+Looped:wght@400;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <header className="topbar">
          <div className="in">
            <Link href="/" className="brand">
              <span className="logo" aria-hidden>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M3 9h18M8 2v4M16 2v4M8 14h3" /></svg>
              </span>
              <span>ห้องประชุม<small>อุทยานเทคโนโลยี มจพ.</small></span>
            </Link>
            <Nav items={MENU.filter((m) => !m.roles || (me && m.roles.includes(me.role))).map(({ href, label }) => ({ href, label }))} />
            <div className="who">
              {me ? (
                <>
                  <span className={`avatar tone-${ROLE_TONE[me.role]}`}>{me.fullName.charAt(0)}</span>
                  <span className="name">{me.fullName}<small>{ROLE[me.role]}</small></span>
                  <form action={logout}><button className="secondary">ออก</button></form>
                </>
              ) : (
                <Link href="/login" className="btn">เข้าสู่ระบบ</Link>
              )}
            </div>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site">
          <div className="in">
            <span>ระบบคำนวณค่าบริการห้องประชุมและบริหารรายได้ · อุทยานเทคโนโลยี มจพ.</span>
            <span>เวลาทำการ 08:00–16:00 น.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
