import { Router } from 'express';
import { env } from '../env';
import { prisma } from '../db';
import { runIngestion } from '../services/ingestion';

export const adminRouter = Router();

/**
 * حماية بسيطة بتوكن. في الإنتاج لازم:
 * - توكن طويل وعشوائي (32+ حرف)
 * - HTTPS
 * - معدل محاولات محدود (rate limit)
 */
adminRouter.use((req, res, next) => {
  const token = req.header('x-admin-token');
  // ADMIN_TOKEN مش متظبّط → كل الطلبات مرفوضة (fail closed)
  if (!env.adminToken || !token || token !== env.adminToken) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  next();
});

/** POST /api/admin/ingest  { source?: string } */
adminRouter.post('/ingest', async (req, res) => {
  const source = typeof req.body?.source === 'string' ? req.body.source : undefined;

  try {
    const results = await runIngestion({ only: source ? [source] : undefined });
    res.json({ data: results });
  } catch (error) {
    res.status(500).json({ error: 'ingest_failed', message: (error as Error).message });
  }
});

/** GET /api/admin/sources — حالة كل مصدر */
adminRouter.get('/sources', async (_req, res) => {
  const sources = await prisma.source.findMany({
    include: { _count: { select: { jobs: true } } },
    orderBy: { key: 'asc' },
  });
  res.json({ data: sources });
});
