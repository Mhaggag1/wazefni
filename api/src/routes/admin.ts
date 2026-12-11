import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { env } from '../env';
import { prisma } from '../db';
import { runIngestion, runIngestionBatch } from '../services/ingestion';
import { readIngestCursor } from '../services/ingestion/state';
import { rateLimit } from '../lib/rate-limit';
import { runAlertDigest } from '../services/alerts';

export const adminRouter = Router();

function tokenMatches(provided: string): boolean {
  if (!env.adminToken || !provided) return false;
  // مقارنة بوقت ثابت — مش مقارنة نص عادية عشان ما تتقريش بالفرق الزمني
  const given = createHash('sha256').update(provided).digest();
  const expected = createHash('sha256').update(env.adminToken).digest();
  return timingSafeEqual(given, expected);
}

/**
 * حماية بتوكن. في الإنتاج لازم:
 * - توكن طويل وعشوائي (32+ حرف)
 * - HTTPS
 * - معدل محاولات محدود (rate limit) — موجود تحت
 */
adminRouter.use((req, res, next) => {
  res.setHeader('cache-control', 'no-store');

  const limit = rateLimit(`admin:${req.ip ?? 'unknown'}`, 30, 10 * 60_000);
  if (!limit.allowed) {
    res.status(429).json({ error: 'too_many_requests' });
    return;
  }

  const token = req.header('x-admin-token') ?? '';
  // ADMIN_TOKEN مش متظبّط → كل الطلبات مرفوضة (fail closed)
  if (!tokenMatches(token)) {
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

    const results = await runIngestion({ only, trigger: 'admin' });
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

/**
 * GET /api/admin/stats — لوحة التحكم: أرقام الكتالوج + آخر تشغيل سحب.
 * قراءة بس، ومفيش أي بيانات شخصية عن الزوار.
 */
adminRouter.get('/stats', async (_req, res) => {
  const now = new Date();
  const dayAgo = new Date(Date.now() - 86_400_000);
  const staleBefore = new Date(Date.now() - 7 * 86_400_000);
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [
    totalJobs,
    newToday,
    expired,
    stale,
    companies,
    sources,
    pending,
    confirmed,
    unsubscribed,
    sentToday,
    lastRun,
  ] = await Promise.all([
    prisma.job.count(),
    prisma.job.count({ where: { createdAt: { gte: dayAgo } } }),
    prisma.job.count({ where: { expiresAt: { not: null, lt: now } } }),
    prisma.job.count({ where: { lastSeenAt: { lt: staleBefore } } }),
    prisma.company.count(),
    prisma.source.findMany({
      include: { _count: { select: { jobs: true } } },
      orderBy: { key: 'asc' },
    }),
    prisma.jobAlert.count({ where: { status: 'pending' } }),
    prisma.jobAlert.count({ where: { status: 'confirmed' } }),
    prisma.jobAlert.count({ where: { status: 'unsubscribed' } }),
    prisma.alertDelivery.count({ where: { sentAt: { gte: todayStart } } }),
    prisma.ingestRun.findFirst({ orderBy: { startedAt: 'desc' } }),
  ]);

  let detail: unknown = null;
  if (lastRun?.detail) {
    try {
      detail = JSON.parse(lastRun.detail);
    } catch {
      detail = null;
    }
  }

  res.json({
    data: {
      generatedAt: new Date().toISOString(),
      jobs: { total: totalJobs, newToday, expired, stale },
      companies: { total: companies },
      sources: sources.map((source) => ({
        key: source.key,
        name: source.name,
        enabled: source.enabled,
        jobs: source._count.jobs,
        lastRunAt: source.lastRunAt,
        lastStatus: source.lastStatus,
        lastError: source.lastError,
      })),
      alerts: { pending, confirmed, unsubscribed, sentToday },
      ingest: {
        lastRun: lastRun
          ? {
              id: lastRun.id,
              startedAt: lastRun.startedAt,
              finishedAt: lastRun.finishedAt,
              durationMs: lastRun.durationMs,
              ok: lastRun.ok,
              created: lastRun.created,
              updated: lastRun.updated,
              duplicates: lastRun.duplicates,
              errors: lastRun.errors,
              trigger: lastRun.trigger,
              error: lastRun.error,
              sources: detail,
            }
          : null,
      },
    },
  });
});

/**
 * POST /api/admin/alerts/send  { dryRun?: boolean }
 * تشغيل الملخص اليومي يدويًا. dryRun بيرجّع مين هيتابعله إيه من غير ما يبعت.
 */
adminRouter.post('/alerts/send', async (req, res) => {
  const dryRun = req.body?.dryRun === true;
  try {
    const result = await runAlertDigest({ dryRun });
    res.json({ data: result });
  } catch (error) {
    const message = (error as Error).message;
    res.status(message.startsWith('mail_not_configured') ? 503 : 500).json({
      error: message.startsWith('mail_not_configured') ? 'mail_not_configured' : 'digest_failed',
      message,
    });
  }
});
