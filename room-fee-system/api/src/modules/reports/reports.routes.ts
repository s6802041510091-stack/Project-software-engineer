import { Router } from 'express';
import { RequestStatus as S, Role } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { requireRole } from '../../middleware/auth';

export const reportsRouter = Router();
reportsRouter.use(requireRole(Role.EXECUTIVE, Role.TRAINING, Role.FINANCE));

const DONE: S[] = [S.CANCELLED, S.REJECTED, S.ROOM_UNAVAILABLE, S.DRAFT];

/** สรุปสำหรับผู้บริหาร: จำนวนคำขอ รายได้ ภายใน/ภายนอก การใช้ห้อง และคะแนนประเมิน (?from=YYYY-MM-DD&to=YYYY-MM-DD) */
reportsRouter.get('/summary', async (req, res) => {
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(new Date().getFullYear(), 0, 1);
  const to = req.query.to ? new Date(String(req.query.to)) : new Date();
  to.setHours(23, 59, 59, 999);

  const [requests, receipts, items, survey] = await Promise.all([
    prisma.bookingRequest.findMany({ where: { createdAt: { gte: from, lte: to } }, select: { status: true, isChargeable: true, org: { select: { orgType: true } } } }),
    prisma.receipt.findMany({ where: { paidAt: { gte: from, lte: to } }, select: { amount: true, paidAt: true, invoice: { select: { request: { select: { org: { select: { orgType: true } } } } } } } }),
    prisma.requestItem.findMany({ where: { useDate: { gte: from, lte: to }, request: { status: { notIn: DONE } } }, select: { room: { select: { name: true } } } }),
    prisma.surveyResponse.groupBy({ by: ['questionId'], _avg: { score: true }, _count: true, where: { submittedAt: { gte: from, lte: to } } }),
  ]);
  const questions = await prisma.surveyQuestion.findMany();

  const count = <T>(xs: T[], key: (x: T) => string) => xs.reduce<Record<string, number>>((m, x) => ((m[key(x)] = (m[key(x)] ?? 0) + 1), m), {});
  const revenueBy = (key: (r: (typeof receipts)[number]) => string) =>
    receipts.reduce<Record<string, number>>((m, r) => ((m[key(r)] = (m[key(r)] ?? 0) + Number(r.amount)), m), {});

  res.json({
    range: { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) },
    totalRequests: requests.length,
    byStatus: count(requests, (r) => r.status),
    byCustomerType: count(requests.filter((r) => !DONE.includes(r.status)), (r) => r.org.orgType),
    freeOfCharge: requests.filter((r) => !r.isChargeable && !DONE.includes(r.status)).length,
    revenue: receipts.reduce((s, r) => s + Number(r.amount), 0),
    revenueByCustomerType: revenueBy((r) => r.invoice.request.org.orgType),
    revenueByMonth: revenueBy((r) => r.paidAt.toISOString().slice(0, 7)),
    roomDays: count(items, (i) => i.room.name),
    survey: survey.map((s) => ({ question: questions.find((q) => q.id === s.questionId)?.questionText, avg: s._avg.score, responses: s._count })),
  });
});
