import { Router } from 'express';
import { prisma } from '../../lib/prisma';

export const authRouter = Router();

authRouter.get('/me', (req, res) => {
  res.json(req.user ?? null);
});

/** รายชื่อผู้ใช้ตัวอย่างสำหรับหน้า login ช่วงพัฒนา (ปิดเมื่อ AUTH_MODE ไม่ใช่ dev) */
authRouter.get('/dev-users', async (_req, res) => {
  if (process.env.AUTH_MODE !== 'dev') return res.status(404).json({ error: 'ไม่มีในโหมดนี้' });
  res.json(await prisma.user.findMany({ where: { authUserId: null }, include: { org: true }, orderBy: { id: 'asc' } }));
});
