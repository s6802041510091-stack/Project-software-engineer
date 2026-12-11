import { Router } from 'express';
import { RequestStatus as S } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { HttpError, idParam, parse } from '../../lib/http';
import { me, requireUser } from '../../middleware/auth';
import { isOwner, loadRequest } from '../requests/requests.service';

export const surveysRouter = Router();

surveysRouter.get('/questions', async (_req, res) => {
  res.json(await prisma.surveyQuestion.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }));
});

/** ผู้ขอทำแบบประเมินหลังใช้ห้อง */
surveysRouter.post('/requests/:id', requireUser, async (req, res) => {
  const body = parse(
    z.object({ answers: z.array(z.object({ questionId: z.number().int(), score: z.number().int().min(1).max(5), comment: z.string().optional() })).min(1) }),
    req.body,
  );
  const r = await loadRequest(prisma, idParam(req));
  if (!isOwner(me(req), r)) throw new HttpError(403, 'ทำแบบประเมินได้เฉพาะผู้ขอ');
  if (!([S.USED, S.AWAITING_REFUND, S.CLOSED] as S[]).includes(r.status)) throw new HttpError(409, 'ทำแบบประเมินได้หลังใช้ห้องแล้ว');
  if (r.surveyResponses.length) throw new HttpError(409, 'ทำแบบประเมินไปแล้ว');
  await prisma.surveyResponse.createMany({ data: body.answers.map((a) => ({ ...a, requestId: r.id })) });
  res.status(201).json({ ok: true });
});
