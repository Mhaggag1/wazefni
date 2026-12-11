import { Router } from 'express';
import { env } from '../env';
import { prisma } from '../db';
import { toCitySlug } from '../lib/city-slug';
import { activeJobWhere } from '../lib/job-visibility';
import { NICHE_PAGES } from '../lib/niches';

export const seoRouter = Router();

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** GET /sitemap.xml — ديناميكي: كل وظيفة/تصنيف/مقال */
seoRouter.get('/sitemap.xml', async (_req, res) => {
  const [jobs, categories, articles, cityRows, companies] = await Promise.all([
    prisma.job.findMany({
      // الوظائف المنتهية مش بتتحط في الـ sitemap — الصفحة بترجع 404
      where: activeJobWhere(),
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
      // السقف عالي عن قصد: كتالوج الإنتاج عدّى 10 آلاف وظيفة، وأي سقف أقل
      // معناه صفحات مش موجودة في الـ sitemap خالص. الملف بيتحمل عادي لغاية
      // 50 ألف رابط (حد جوجل) — لو عدّيناها هنقسمه sitemap index.
      take: 50_000,
    }),
    prisma.category.findMany({ select: { slug: true } }),
    prisma.article.findMany({ select: { slug: true, publishedAt: true } }),
    prisma.job.groupBy({
      by: ['city'],
      where: { city: { not: null }, AND: [activeJobWhere()] },
      _count: { _all: true },
      orderBy: { _count: { city: 'desc' } },
      take: 40,
    }),
    prisma.company.findMany({
      where: { jobs: { some: activeJobWhere() } },
      select: { slug: true },
      take: 200,
    }),
  ]);

  const base = env.siteUrl;
  const entries: Array<{ loc: string; lastmod?: string; changefreq?: string; priority?: string }> = [
    { loc: `${base}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${base}/jobs`, changefreq: 'hourly', priority: '0.9' },
    { loc: `${base}/articles`, changefreq: 'weekly', priority: '0.6' },
    { loc: `${base}/cities`, changefreq: 'daily', priority: '0.7' },
    { loc: `${base}/companies`, changefreq: 'daily', priority: '0.7' },
    { loc: `${base}/alerts`, changefreq: 'monthly', priority: '0.5' },
    { loc: `${base}/post-a-job`, changefreq: 'monthly', priority: '0.6' },
    { loc: `${base}/how-we-collect`, changefreq: 'monthly', priority: '0.4' },
    { loc: `${base}/about`, changefreq: 'monthly', priority: '0.3' },
    { loc: `${base}/privacy`, changefreq: 'yearly', priority: '0.2' },
    { loc: `${base}/terms`, changefreq: 'yearly', priority: '0.2' },
    { loc: `${base}/contact`, changefreq: 'yearly', priority: '0.3' },
    ...categories.map((category) => ({
      loc: `${base}/category/${category.slug}`,
      changefreq: 'daily',
      priority: '0.8',
    })),
    ...NICHE_PAGES.map((niche) => ({
      loc: `${base}/niche/${niche.slug}`,
      changefreq: 'daily',
      priority: '0.8',
    })),
    ...cityRows
      .filter((row) => row.city && row.city.trim().length > 1)
      .map((row) => ({
        loc: `${base}/city/${toCitySlug(row.city as string)}`,
        changefreq: 'daily',
        priority: '0.8',
      })),
    ...companies.map((company) => ({
      loc: `${base}/company/${company.slug}`,
      changefreq: 'daily',
      priority: '0.6',
    })),
    ...jobs.map((job) => ({
      loc: `${base}/jobs/${job.slug}`,
      lastmod: job.updatedAt.toISOString(),
      changefreq: 'weekly',
      priority: '0.7',
    })),
    ...articles.map((article) => ({
      loc: `${base}/articles/${article.slug}`,
      lastmod: article.publishedAt.toISOString(),
      changefreq: 'monthly',
      priority: '0.6',
    })),
  ];

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (entry) =>
      `  <url><loc>${escapeXml(entry.loc)}</loc>${
        entry.lastmod ? `<lastmod>${entry.lastmod}</lastmod>` : ''
      }${entry.changefreq ? `<changefreq>${entry.changefreq}</changefreq>` : ''}${
        entry.priority ? `<priority>${entry.priority}</priority>` : ''
      }</url>`,
  )
  .join('\n')}
</urlset>`;

  res.type('application/xml').send(body);
});

/** GET /robots.txt */
seoRouter.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      // لوحة التحكم مش للفهرسة — البيانات نفسها محمية بالتوكن
      'Disallow: /admin',
      '',
      `Sitemap: ${env.siteUrl}/sitemap.xml`,
      '',
    ].join('\n'),
  );
});
