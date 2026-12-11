import { Router } from 'express';
import { Decision, RequestStatus as S, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { HttpError, idParam, parse } from '../../lib/http';
import { notifyUsers } from '../../lib/notify';
import { me, requireRole } from '../../middleware/auth';
import { afterFullyApproved, changeStatus, loadRequest, notifyApprover } from '../requests/requests.service';

export const approvalsRouter = Router();
approvalsRouter.use(requireRole(Role.APPROVER));

/** คำขอที่ถึงคิวของตำแหน่งผู้ใช้ (ขั้นก่อนหน้าอนุมัติครบแล้ว) */
approvalsRouter.get('/pending', async (req, res) => {
  const u = me(req);
  const steps = await prisma.approvalStep.findMany({
    where: { approverRole: u.position ?? '', decision: Decision.PENDING, request: { status: S.PENDING_APPROVAL } },
    include: {
      request: {
        include: {
          org: true,
          items: { include: { room: { select: { name: true } } } },
          chargeLines: { select: { amount: true } },
          approvalSteps: { orderBy: { seq: 'asc' } },
        },
      },
    },
    orderBy: { id: 'asc' },
  });
  res.json(steps.filter((s) => s.request.approvalSteps.filter((p) => p.seq < s.seq).every((p) => p.decision === Decision.APPROVED)));
});

approvalsRouter.post('/:stepId/decide', async (req, res) => {
  const u = me(req);
  const body = parse(z.object({ decision: z.enum([Decision.APPROVED, Decision.REJECTED, Decision.RETURNED]), comment: z.string().optional() }), req.body);
  const requestId = await prisma.$transaction(async (tx) => {
    const step = await tx.approvalStep.findUnique({ where: { id: idParam(req, 'stepId') } });
    if (!step) throw new HttpError(404, 'ไม่พบขั้นอนุมัติ');
    if (step.approverRole !== u.position) throw new HttpError(403, `ขั้นนี้สำหรับ ${step.approverRole}`);
    if (step.decision !== Decision.PENDING) throw new HttpError(409, 'ขั้นนี้พิจารณาไปแล้ว');
    const r = await loadRequest(tx, step.requestId);
    if (r.status !== S.PENDING_APPROVAL) throw new HttpError(409, 'คำขอไม่ได้อยู่ในขั้นรออนุมัติ');
    if (r.approvalSteps.some((p) => p.seq < step.seq && p.decision !== Decision.APPROVED)) throw new HttpError(409, 'ยังไม่ถึงคิวขั้นนี้');

    await tx.approvalStep.update({ where: { id: step.id }, data: { decision: body.decision, comment: body.comment, approverId: u.id, decidedAt: new Date() } });

    if (body.decision === Decision.REJECTED) {
      await changeStatus(tx, r, S.REJECTED, u, body.comment);
      notifyUsers([r.requester?.email, r.contactEmail], `ไม่อนุมัติ ${r.requestNo}`, r.id, body.comment);
    } else if (body.decision === Decision.RETURNED) {
      await tx.bookingRequest.update({ where: { id: r.id }, data: { priceCheckedAt: null } });
      await changeStatus(tx, r, S.REVIEWING, u, `ส่งกลับให้แก้: ${body.comment ?? ''}`);
    } else {
      const next = r.approvalSteps.find((p) => p.seq > step.seq);
      if (next) notifyApprover(next.approverRole, r);
      else await afterFullyApproved(tx, await loadRequest(tx, r.id));
    }
    return r.id;
  });
  res.json(await loadRequest(prisma, requestId));
});
