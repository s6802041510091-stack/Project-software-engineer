import nodemailer from 'nodemailer';
import type { Role } from '@prisma/client';
import { prisma } from './prisma';

// ช่วงพัฒนา อีเมลทั้งหมดไปที่ Mailpit (เปิดดูได้ที่ http://localhost:8025) ไม่ได้ส่งออกจริง
const transport = process.env.SMTP_HOST
  ? nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT ?? 1025), secure: false })
  : null;

const FROM = process.env.MAIL_FROM ?? 'ระบบห้องประชุม <no-reply@example.com>';
const WEB_URL = process.env.WEB_URL ?? 'http://localhost:3000';

export async function sendMail(to: string[], subject: string, text: string) {
  if (!to.length) return;
  if (!transport) {
    console.log(`[mail] ${subject} -> ${to.join(', ')}`);
    return;
  }
  try {
    await transport.sendMail({ from: FROM, to, subject, text });
  } catch (e) {
    console.error('[mail] ส่งไม่สำเร็จ', e);
  }
}

/** แจ้งทุกคนในบทบาทที่กำหนด พร้อมลิงก์ไปที่คำขอ (ไม่รอผล เพื่อไม่ให้ API ช้า) */
export function notifyRoles(roles: Role[], subject: string, requestId: number, detail = '') {
  void prisma.user
    .findMany({ where: { role: { in: roles } }, select: { email: true } })
    .then((users) => sendMail(users.map((u) => u.email), subject, `${detail}\n\nดูคำขอ: ${WEB_URL}/requests/${requestId}`))
    .catch((e) => console.error('[notify]', e));
}

export function notifyUsers(emails: (string | null | undefined)[], subject: string, requestId: number, detail = '') {
  void sendMail(emails.filter((e): e is string => !!e), subject, `${detail}\n\nดูคำขอ: ${WEB_URL}/requests/${requestId}`);
}
