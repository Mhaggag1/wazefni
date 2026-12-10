import { Router } from 'express';
import { prisma } from '../db';

export const metaRouter = Router();

/** GET /api/categories — للفلاتر وصفحات SEO */
metaRouter.get('/categories', async (_req, res) => {
  const categories = await prisma.category.findMany({
    orderBy: { order: 'asc' },
    include: { _count: { select: { jobs: true } } },
  });

  res.json({
    data: categories.map(({ _count, ...category }) => ({ ...category, jobsCount: _count.jobs })),
  });
});

/** GET /api/cities — أكتر المدن فيها وظائف */
metaRouter.get('/cities', async (_req, res) => {
  const rows = await prisma.job.groupBy({
    by: ['city'],
    where: { city: { not: null } },
    _count: { _all: true },
    orderBy: { _count: { city: 'desc' } },
    take: 30,
  });

  res.json({
    data: rows
      .filter((row) => row.city && row.city.trim().length > 1)
      .map((row) => ({ city: row.city, jobsCount: row._count._all })),
  });
});

/** GET /api/skills — أكتر المهارات طلبًا */
metaRouter.get('/skills', async (_req, res) => {
  const rows = await prisma.jobSkill.groupBy({
    by: ['skillId'],
    _count: { _all: true },
    orderBy: { _count: { skillId: 'desc' } },
    take: 40,
  });

  const skills = await prisma.skill.findMany({
    where: { id: { in: rows.map((row) => row.skillId) } },
  });

  const byId = new Map(skills.map((skill) => [skill.id, skill]));
  res.json({
    data: rows
      .map((row) => {
        const skill = byId.get(row.skillId);
        return skill ? { ...skill, jobsCount: row._count._all } : null;
      })
      .filter(Boolean),
  });
});

/** GET /api/stats — أرقام للـ homepage */
metaRouter.get('/stats', async (_req, res) => {
  const dayAgo = new Date(Date.now() - 86_400_000);
  const [jobs, companies, remote, withSalary, newToday, categories, sources] = await Promise.all([
    prisma.job.count(),
    prisma.company.count(),
    prisma.job.count({ where: { isRemote: true } }),
    prisma.job.count({ where: { OR: [{ salaryMin: { not: null } }, { salaryMax: { not: null } }] } }),
    prisma.job.count({ where: { createdAt: { gte: dayAgo } } }),
    prisma.category.count(),
    prisma.source.findMany({ select: { key: true, name: true, lastRunAt: true, lastStatus: true } }),
  ]);

  res.json({
    data: { jobs, companies, remote, withSalary, newToday, categories, sources },
  });
});
