import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodType } from 'zod';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** อ่าน :id จาก URL เป็นตัวเลข */
export function idParam(req: Request, name = 'id'): number {
  const id = Number(req.params[name]);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, `${name} ไม่ถูกต้อง`);
  return id;
}

/** ตรวจ body ด้วย zod แล้วคืนค่าที่ผ่านการตรวจแล้ว */
export function parse<T>(schema: ZodType<T>, data: unknown): T {
  return schema.parse(data);
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'ข้อมูลไม่ถูกต้อง', issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
  }
  console.error(err);
  res.status(500).json({ error: 'เกิดข้อผิดพลาดในระบบ' });
}
