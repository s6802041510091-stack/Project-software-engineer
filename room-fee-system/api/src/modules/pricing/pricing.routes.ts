import { Router } from 'express';
import { CustomerType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { parse } from '../../lib/http';
import { priceRequest } from './pricing.service';

export const itemSchema = z.object({
  roomId: z.coerce.number().int().positive(),
  layoutId: z.coerce.number().int().positive().optional(),
  useDate: z.iso.date(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
});
export const addonSchema = z.object({ addonId: z.coerce.number().int().positive(), qty: z.coerce.number().int().positive() });

const estimateSchema = z.object({
  customerType: z.enum(CustomerType),
  items: z.array(itemSchema).min(1),
  addons: z.array(addonSchema).default([]),
});

export const pricingRouter = Router();

/** ประเมินราคาล่วงหน้า (หน้าเว็บสาธารณะใช้ได้ ไม่ต้องเข้าสู่ระบบ) */
pricingRouter.post('/estimate', async (req, res) => {
  const body = parse(estimateSchema, req.body);
  res.json(await priceRequest(prisma, body.customerType, body.items, body.addons));
});
