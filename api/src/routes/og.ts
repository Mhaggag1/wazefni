import { createHash } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { env } from '../env';
import { prisma } from '../db';
import { renderJobCard } from '../services/og-image';

export const ogRouter = Router();

/** كاش بسيط في الذاكرة، الصورة ثابتة للوظيفة الواحدة، ومفيش داعي نرسمها كل طلب. */
const MAX_CACHED = 400;
const cache = new Map<string, { body: Buffer; etag: string }>();

function cacheKey(job: {
  slug: string;
  title: string;
  company: { name: string };
  city: string | null;
  employmentType: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
}): string {
  return [job.slug, job.title, job.company.name, job.city, job.employmentType, job.salaryMin, job.salaryMax]
    .map((part) => String(part ?? ''))
    .join('|');
}

function remember(key: string, body: Buffer): { body: Buffer; etag: string } {
  const etag = `"${createHash('sha1').update(body).digest('hex').slice(0, 16)}"`;
  if (cache.size >= MAX_CACHED) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { body, etag });
  return { body, etag };
}

async function sendCard(slug: string, req: Request, res: Response): Promise<void> {
  const job = await prisma.job.findUnique({
    where: { slug },
    select: {
      slug: true,
      title: true,
      city: true,
      country: true,
      isRemote: true,
      employmentType: true,
      salaryMin: true,
      salaryMax: true,
      currency: true,
      salaryPeriod: true,
      company: { select: { name: true } },
    },
  });

  if (!job) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  const key = cacheKey(job);
  let cached = cache.get(key);

  if (!cached) {
    const body = await renderJobCard(
      {
        slug: job.slug,
        title: job.title,
        city: job.city,
        country: job.country,
        isRemote: job.isRemote,
        employmentType: job.employmentType,
        salaryMin: job.salaryMin,
        salaryMax: job.salaryMax,
        currency: job.currency,
        salaryPeriod: job.salaryPeriod,
        companyName: job.company.name,
      },
      new URL(env.siteUrl).host,
    );

    // مفيش مكتبة رسم على السيرفر: بنحوّل على صورة الموقع الافتراضية
    if (!body) {
      res.redirect(302, `${env.siteUrl}/brand/og-image.png`);
      return;
    }
    cached = remember(key, body);
  }

  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400');
  res.setHeader('ETag', cached.etag);

  if (req.header('if-none-match') === cached.etag) {
    res.status(304).end();
    return;
  }

  res.status(200).end(cached.body);
}

/**
 * GET /api/og/job/:slug.png، صورة المشاركة لكارت الوظيفة.
 *
 * الـ slug ممكن ييجي بـ .png أو من غيرها، والاتنين بيروحوا لنفس الصورة.
 */
ogRouter.get('/job/:slug', async (req, res) => {
  const slug = req.params.slug.replace(/\.png$/i, '');
  await sendCard(slug, req, res);
});
