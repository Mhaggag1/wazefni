import { Router } from 'express';
import { env } from '../env';
import { prisma } from '../db';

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
  const [jobs, categories, articles] = await Promise.all([
    prisma.job.findMany({
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
      take: 5000,
    }),
    prisma.category.findMany({ select: { slug: true } }),
    prisma.article.findMany({ select: { slug: true, publishedAt: true } }),
  ]);

  const base = env.siteUrl;
  const entries: Array<{ loc: string; lastmod?: string; changefreq?: string; priority?: string }> = [
    { loc: `${base}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${base}/jobs`, changefreq: 'hourly', priority: '0.9' },
    { loc: `${base}/articles`, changefreq: 'weekly', priority: '0.6' },
    { loc: `${base}/about`, changefreq: 'monthly', priority: '0.3' },
    { loc: `${base}/privacy`, changefreq: 'yearly', priority: '0.2' },
    { loc: `${base}/contact`, changefreq: 'yearly', priority: '0.3' },
    ...categories.map((category) => ({
      loc: `${base}/category/${category.slug}`,
      changefreq: 'daily',
      priority: '0.8',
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
    ['User-agent: *', 'Allow: /', 'Disallow: /api/', '', `Sitemap: ${env.siteUrl}/sitemap.xml`, ''].join(
      '\n',
    ),
  );
});
