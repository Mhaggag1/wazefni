import { Router } from 'express';
import { prisma } from '../db';

export const articlesRouter = Router();

/** GET /api/articles — محتوى أصلي (شرط AdSense + محرّك ترافيك SEO) */
articlesRouter.get('/', async (_req, res) => {
  const articles = await prisma.article.findMany({
    orderBy: { publishedAt: 'desc' },
    select: { id: true, slug: true, title: true, excerpt: true, category: true, publishedAt: true },
  });
  res.json({ data: articles });
});

articlesRouter.get('/:slug', async (req, res) => {
  const article = await prisma.article.findUnique({ where: { slug: req.params.slug } });
  if (!article) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  res.json({ data: article });
});
