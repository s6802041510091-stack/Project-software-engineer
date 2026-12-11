import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { HttpError, idParam } from '../../lib/http';

// ข้อมูลสาธารณะ: ห้อง รูปแบบการจัด ราคาที่ใช้อยู่ บริการเสริม และหน่วยงาน
export const roomsRouter = Router();

const currentRates = () => ({
  where: { effectiveFrom: { lte: new Date() }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date() } }] },
  orderBy: [{ customerType: 'asc' as const }, { period: 'asc' as const }],
});

roomsRouter.get('/rooms', async (_req, res) => {
  res.json(
    await prisma.room.findMany({
      where: { isActive: true },
      include: { layouts: { orderBy: { capacity: 'asc' } }, rateRules: currentRates(), children: { select: { id: true, name: true } } },
      orderBy: [{ floor: 'desc' }, { id: 'asc' }],
    }),
  );
});

roomsRouter.get('/rooms/:id', async (req, res) => {
  const room = await prisma.room.findUnique({
    where: { id: idParam(req) },
    include: {
      layouts: { orderBy: { capacity: 'asc' } },
      rateRules: { ...currentRates(), include: { regulation: true } },
      parent: { select: { id: true, name: true } },
      children: { select: { id: true, name: true } },
    },
  });
  if (!room) throw new HttpError(404, 'ไม่พบห้อง');
  res.json(room);
});

roomsRouter.get('/addons', async (_req, res) => {
  res.json(await prisma.addon.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } }));
});

roomsRouter.get('/organizations', async (_req, res) => {
  res.json(await prisma.organization.findMany({ orderBy: [{ orgType: 'asc' }, { name: 'asc' }] }));
});
