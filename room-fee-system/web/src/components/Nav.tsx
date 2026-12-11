'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** เมนูบน ไฮไลต์หน้าที่เปิดอยู่ */
export function Nav({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  const active = (href: string) =>
    href === '/' ? path === '/' || path.startsWith('/rooms') : href === '/requests' ? path === '/requests' || /^\/requests\/\d/.test(path) : path.startsWith(href);
  return (
    <nav className="nav">
      {items.map((m) => (
        <Link key={m.href} href={m.href} className={active(m.href) ? 'active' : undefined}>{m.label}</Link>
      ))}
    </nav>
  );
}
