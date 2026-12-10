import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';

export const engageRouter = Router();

const alertSchema = z.object({
  email: z.string().trim().email().max(160),
  q: z.string().trim().max(120).optional().or(z.literal('')),
  city: z.string().trim().max(80).optional().or(z.literal('')),
  category: z.string().trim().max(80).optional().or(z.literal('')),
  employmentType: z.string().trim().max(40).optional().or(z.literal('')),
  remote: z.boolean().optional(),
});

/** POST /api/alerts — تسجيل تنبيه وظائف بالإيميل */
engageRouter.post('/alerts', async (req, res) => {
  const parsed = alertSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid_body', issues: parsed.error.issues.map((i) => i.message) });
    return;
  }

  const data = parsed.data;
  const alert = await prisma.jobAlert.create({
    data: {
      email: data.email.toLowerCase(),
      q: data.q || null,
      city: data.city || null,
      category: data.category || null,
      employmentType: data.employmentType || null,
      remote: data.remote ?? false,
    },
    select: { id: true, createdAt: true },
  });

  res.status(201).json({ data: { id: alert.id, createdAt: alert.createdAt } });
});

const submissionSchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  contactName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  title: z.string().trim().min(3).max(160),
  city: z.string().trim().max(80).optional().or(z.literal('')),
  country: z.string().trim().max(80).optional().or(z.literal('')),
  employmentType: z.string().trim().max(40).optional().or(z.literal('')),
  remote: z.boolean().optional(),
  salaryMin: z.coerce.number().int().min(0).max(10_000_000).optional(),
  salaryMax: z.coerce.number().int().min(0).max(10_000_000).optional(),
  description: z.string().trim().min(40).max(8000),
  url: z.string().trim().url().max(400).optional().or(z.literal('')),
});

/** POST /api/submissions — طلب نشر وظيفة من شركة */
engageRouter.post('/submissions', async (req, res) => {
  const parsed = submissionSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid_body', issues: parsed.error.issues.map((i) => i.message) });
    return;
  }

  const data = parsed.data;
  const submission = await prisma.jobSubmission.create({
    data: {
      companyName: data.companyName,
      contactName: data.contactName,
      email: data.email.toLowerCase(),
      phone: data.phone || null,
      title: data.title,
      city: data.city || null,
      country: data.country || null,
      employmentType: data.employmentType || null,
      remote: data.remote ?? false,
      salaryMin: data.salaryMin ?? null,
      salaryMax: data.salaryMax ?? null,
      description: data.description,
      url: data.url || null,
    },
    select: { id: true, createdAt: true },
  });

  res.status(201).json({ data: { id: submission.id, createdAt: submission.createdAt } });
});
