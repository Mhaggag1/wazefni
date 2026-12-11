import { Router } from 'express';
import { env } from '../env';
import { prisma } from '../db';
import { runIngestion, runIngestionBatch } from '../services/ingestion';
import { readIngestCursor } from '../services/ingestion/state';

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

function positiveNumber(value: unknown): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : undefined;
}

/**
 * POST /api/admin/ingest  { source?, mode?, maxMs?, maxJobs? }
 *
 * mode = "full" (الافتراضي): سحب كامل من كل المصادر — نفس السلوك القديم.
 * mode = "batch": دفعة محدودة بالوقت والعدد، بتحفظ مكانها. ده اللي بيناديه
 * الفنكشن المجدول على Netlify. بيرجع 409 لو فيه سحب تاني شغال.
 */
adminRouter.post('/ingest', async (req, res) => {
  const source = typeof req.body?.source === 'string' ? req.body.source : undefined;
  const only = source ? [source] : undefined;
  const mode = req.body?.mode === 'batch' ? 'batch' : 'full';

  try {
    if (mode === 'batch') {
      const result = await runIngestionBatch({
        only,
        maxMs: positiveNumber(req.body?.maxMs),
        maxJobs: positiveNumber(req.body?.maxJobs),
        holder: `http:${req.ip ?? 'unknown'}:${Date.now()}`,
      });
      res.status(result.status === 'busy' ? 409 : 200).json({ data: result });
      return;
    }

    const results = await runIngestion({ only });
    res.json({ data: results });
  } catch (error) {
    res.status(500).json({ error: 'ingest_failed', message: (error as Error).message });
  }
});

/** GET /api/admin/ingest/state — وصلنا لفين في الدورة الحالية؟ */
adminRouter.get('/ingest/state', async (_req, res) => {
  const [cursor, lease] = await Promise.all([
    readIngestCursor(),
    prisma.ingestLease.findUnique({ where: { key: 'ingest' } }),
  ]);

  res.json({
    data: {
      cursor,
      running: Boolean(lease && lease.expiresAt.getTime() > Date.now()),
      lease: lease
        ? { holder: lease.holder, acquiredAt: lease.acquiredAt, expiresAt: lease.expiresAt }
        : null,
      jobTtlDays: env.jobTtlDays,
      batch: { maxMs: env.ingest.batchMs, maxJobs: env.ingest.batchJobs },
    },
  });
});

/** GET /api/admin/sources — حالة كل مصدر */
adminRouter.get('/sources', async (_req, res) => {
  const sources = await prisma.source.findMany({
    include: { _count: { select: { jobs: true } } },
    orderBy: { key: 'asc' },
  });
  res.json({ data: sources });
});
