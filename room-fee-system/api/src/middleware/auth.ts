import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { HttpError } from '../lib/http';

function readCookie(header: string | undefined, name: string) {
  return header
    ?.split(';')
    .map((c) => c.trim().split('='))
    .find(([k]) => k === name)?.[1];
}

/**
 * AUTH_MODE=dev: เลือกผู้ใช้จากคุกกี้ uid (ตั้งจากหน้า /login ของเว็บ) ใช้ระหว่างพัฒนาเท่านั้น
 * AUTH_MODE=sso: ยังไม่ได้ทำ — ต่อกับ SSO ของมหาวิทยาลัย แล้วหา User จาก ssoId
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  if (process.env.AUTH_MODE === 'dev') {
    const uid = Number(readCookie(req.headers.cookie, 'uid') ?? req.header('x-user-id'));
    if (Number.isInteger(uid) && uid > 0) {
      const user = await prisma.user.findFirst({
        where: { id: uid, authUserId: null },
        include: { org: true },
      });
      req.user = user ?? undefined;
    }
  }
  next();
}

export function requireUser(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError(401, 'กรุณาเข้าสู่ระบบ'));
  next();
}

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new HttpError(401, 'กรุณาเข้าสู่ระบบ'));
    if (!roles.includes(req.user.role)) return next(new HttpError(403, 'บทบาทนี้ทำรายการนี้ไม่ได้'));
    next();
  };

/** ผู้ใช้ปัจจุบัน (ใช้หลัง requireUser) */
export const me = (req: Request) => req.user!;
