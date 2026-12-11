import { Router, static as serveStatic } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { mkdirSync } from 'node:fs';
import { HttpError } from '../../lib/http';
import { requireUser } from '../../middleware/auth';

// ไฟล์แนบ: ใบเสนอราคาที่เซ็นแล้ว ใบแจ้งหนี้ ใบเสร็จ สำเนาบัตร หนังสือยกเว้นเงินประกัน
const UPLOAD_DIR = process.env.UPLOAD_DIR ?? 'uploads';
mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED = ['.pdf', '.jpg', '.jpeg', '.png'];
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, ALLOWED.includes(extname(file.originalname).toLowerCase())),
});

export const filesRouter = Router();
filesRouter.use(requireUser);

filesRouter.post('/', upload.single('file'), (req, res) => {
  if (!req.file) throw new HttpError(400, `แนบได้เฉพาะ ${ALLOWED.join(', ')} ไม่เกิน 10 MB`);
  res.status(201).json({ path: `/files/${req.file.filename}`, name: req.file.originalname });
});

// ช่วงพัฒนาให้ผู้ที่เข้าสู่ระบบเปิดไฟล์ได้ทุกไฟล์ — ระบบจริงควรตรวจว่าเป็นไฟล์ของคำขอที่ผู้ใช้มีสิทธิ์ดู
filesRouter.use(serveStatic(UPLOAD_DIR));
