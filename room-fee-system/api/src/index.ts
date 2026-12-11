import express from 'express';
import { authenticate } from './middleware/auth';
import { errorHandler } from './lib/http';
import { prisma } from './lib/prisma';
import { authRouter } from './modules/auth/auth.routes';
import { roomsRouter } from './modules/rooms/rooms.routes';
import { pricingRouter } from './modules/pricing/pricing.routes';
import { requestsRouter } from './modules/requests/requests.routes';
import { approvalsRouter } from './modules/approvals/approvals.routes';
import { financeRouter } from './modules/finance/finance.routes';
import { surveysRouter } from './modules/surveys/surveys.routes';
import { reportsRouter } from './modules/reports/reports.routes';
import { filesRouter } from './modules/files/files.routes';

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(authenticate);

app.get('/health', async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ ok: true });
});

app.use('/auth', authRouter);
app.use('/', roomsRouter); // /rooms /addons /organizations
app.use('/pricing', pricingRouter);
app.use('/requests', requestsRouter);
app.use('/approvals', approvalsRouter);
app.use('/finance', financeRouter);
app.use('/surveys', surveysRouter);
app.use('/reports', reportsRouter);
app.use('/files', filesRouter);

app.use((_req, res) => res.status(404).json({ error: 'ไม่พบ endpoint' }));
app.use(errorHandler);

// งานเบื้องหลังที่ล้ม (เช่น ส่งอีเมล) ต้องไม่ทำให้ API ทั้งตัวหยุด
process.on('unhandledRejection', (e) => console.error('[unhandledRejection]', e));

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`API พร้อมที่ http://localhost:${port} (AUTH_MODE=${process.env.AUTH_MODE})`));
