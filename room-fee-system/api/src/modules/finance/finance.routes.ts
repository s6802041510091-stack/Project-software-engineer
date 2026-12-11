import { Router } from 'express';
import { DepositStatus, RequestStatus as S, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { HttpError, idParam, parse } from '../../lib/http';
import { notifyUsers } from '../../lib/notify';
import { me, requireRole } from '../../middleware/auth';
import { changeStatus, closeRequest, loadRequest } from '../requests/requests.service';
import { sumLines } from '../pricing/pricing.service';

export const financeRouter = Router();

/** งานค้างของการเงิน */
financeRouter.get('/queue', requireRole(Role.FINANCE, Role.TRAINING), async (_req, res) => {
  const rows = await prisma.bookingRequest.findMany({
    where: { status: { in: [S.AWAITING_INVOICE, S.AWAITING_PAYMENT, S.USED, S.AWAITING_REFUND] } },
    include: { org: true, chargeLines: { select: { amount: true, isAdjustment: true } }, invoices: { include: { receipts: true } }, deposit: true },
    orderBy: { updatedAt: 'asc' },
  });
  res.json(rows);
});

/** แนบใบแจ้งหนี้ที่การเงินออก */
financeRouter.post('/requests/:id/invoices', requireRole(Role.FINANCE), async (req, res) => {
  const u = me(req);
  const body = parse(
    z.object({ invoiceNo: z.string().min(1), amount: z.coerce.number().positive(), file: z.string().optional(), isSupplementary: z.boolean().default(false) }),
    req.body,
  );
  await prisma.$transaction(async (tx) => {
    const r = await loadRequest(tx, idParam(req));
    if (!body.isSupplementary && r.status !== S.AWAITING_INVOICE) throw new HttpError(409, 'คำขอไม่ได้อยู่ในขั้นรอใบแจ้งหนี้');
    await tx.invoice.create({ data: { requestId: r.id, invoiceNo: body.invoiceNo, amount: body.amount, file: body.file, isSupplementary: body.isSupplementary, issuedById: u.id } });
    if (!body.isSupplementary) {
      await changeStatus(tx, r, S.AWAITING_PAYMENT, u, `ใบแจ้งหนี้ ${body.invoiceNo}`);
      notifyUsers([r.requester?.email, r.contactEmail], `ใบแจ้งหนี้ ${r.requestNo} ยอด ${body.amount} บาท`, r.id);
    }
  });
  res.status(201).json(await loadRequest(prisma, idParam(req)));
});

/** บันทึกใบเสร็จ เมื่อยอดรับครบตามใบแจ้งหนี้หลัก สถานะเป็นชำระแล้ว */
financeRouter.post('/invoices/:id/receipts', requireRole(Role.FINANCE, Role.TRAINING), async (req, res) => {
  const u = me(req);
  const body = parse(
    z.object({ receiptNo: z.string().min(1), amount: z.coerce.number().positive(), paidAt: z.iso.date(), file: z.string().optional() }),
    req.body,
  );
  const requestId = await prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.findUnique({ where: { id: idParam(req) } });
    if (!inv) throw new HttpError(404, 'ไม่พบใบแจ้งหนี้');
    await tx.receipt.create({ data: { invoiceId: inv.id, receiptNo: body.receiptNo, amount: body.amount, paidAt: new Date(body.paidAt), file: body.file, verifiedById: u.id } });
    const r = await loadRequest(tx, inv.requestId);
    const main = r.invoices.filter((i) => !i.isSupplementary);
    const due = sumLines(main);
    const paid = sumLines(main.flatMap((i) => i.receipts));
    if (r.status === S.AWAITING_PAYMENT && paid >= due) await changeStatus(tx, r, S.PAID, u, `รับชำระครบ ${paid} บาท`);
    return r.id;
  });
  res.status(201).json(await loadRequest(prisma, requestId));
});

/** คืนหรือหักเงินประกัน แล้วปิดงาน */
financeRouter.post('/requests/:id/deposit', requireRole(Role.FINANCE), async (req, res) => {
  const body = parse(z.object({ status: z.enum([DepositStatus.REFUNDED, DepositStatus.DEDUCTED]), note: z.string().optional() }), req.body);
  await prisma.$transaction(async (tx) => {
    const r = await loadRequest(tx, idParam(req));
    if (!r.deposit) throw new HttpError(404, 'คำขอนี้ไม่มีเงินประกัน');
    await tx.deposit.update({ where: { id: r.deposit.id }, data: { status: body.status, refundedAt: new Date() } });
    if (r.status === S.AWAITING_REFUND) await closeRequest(tx, await loadRequest(tx, r.id), me(req));
  });
  res.json(await loadRequest(prisma, idParam(req)));
});
