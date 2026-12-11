import { Router } from 'express';
import { prisma } from '../db';
import { toCitySlug } from '../lib/city-slug';
import { activeJobWhere, withActiveJobs } from '../lib/job-visibility';
import { curateCities } from '../lib/cities';
import { getComboIndex } from '../services/combos';
import { jobCardSelect, toJobCard } from './jobs';

export const metaRouter = Router();

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** GET /api/categories — للفلاتر وصفحات SEO */
metaRouter.get('/categories', async (_req, res) => {
  const categories = await prisma.category.findMany({
    orderBy: { order: 'asc' },
    include: { _count: { select: { jobs: { where: activeJobWhere() } } } },
  });

  res.json({
    data: categories.map(({ _count, ...category }) => ({ ...category, jobsCount: _count.jobs })),
  });
});

/**
 * GET /api/cities — مدن المنطقة اللي فيها وظائف + slug لكل مدينة.
 *
 * الترتيب: المدن المنسّقة (القاهرة، الإسكندرية، المنصورة، الرياض، جدة...) الأول،
 * بعدين باقي مدن مصر والخليج بالأعلى عددًا. المدن العالمية اللي إعلاناتها كلها
 * مش محلية (سان فرانسيسكو، سياتل...) مالهاش مكان في القايمة دي.
 */
metaRouter.get('/cities', async (_req, res) => {
  const rows = await prisma.job.groupBy({
    by: ['city', 'country'],
    // الفلترة على الوظائف النشطة من main، والتجميع بالمدينة+البلد من الفرع
    where: { city: { not: null }, AND: [activeJobWhere()] },
    _count: { _all: true },
  });

  const cities = curateCities(
    rows.map((row) => ({
      city: row.city,
      country: row.country,
      jobsCount: row._count._all,
    })),
  );

  res.json({
    data: cities.map(({ city, slug, jobsCount }) => ({ city, slug, jobsCount })),
  });
});

/** GET /api/cities/:slug — صفحة مدينة: بياناتها + وظائفها */
metaRouter.get('/cities/:slug', async (req, res) => {
  const slug = req.params.slug;
  const rows = await prisma.job.groupBy({
    by: ['city', 'country'],
    where: { city: { not: null }, AND: [activeJobWhere()] },
    _count: { _all: true },
  });

  // الـ slug ممكن يكون لاتيني (cairo) أو عربي مُرمّز من نسخة قديمة من القاموس
  // (مدينة-الكويت) — الاتنين بيروحوا لنفس الصفحة عشان مفيش لينك مفهرس يتكسر.
  const decoded = safeDecode(slug);
  const match =
    rows.find((row) => row.city && toCitySlug(row.city) === slug) ??
    rows.find((row) => row.city && row.city.trim() === decoded);
  if (!match?.city) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  const city = match.city;
  const where = withActiveJobs({ city: { contains: city } });

  const [jobs, total, remote] = await Promise.all([
    prisma.job.findMany({
      where,
      orderBy: [{ score: 'desc' }, { postedAt: 'desc' }],
      take: 20,
      select: jobCardSelect,
    }),
    prisma.job.count({ where }),
    prisma.job.count({ where: { AND: [where, { isRemote: true }] } }),
  ]);

  const curated = curateCities(
    rows.map((row) => ({ city: row.city, country: row.country, jobsCount: row._count._all })),
  );

  const siblings = curated
    .filter((row) => row.city !== city)
    .slice(0, 8)
    .map((row) => ({
      city: row.city,
      slug: row.slug,
      country: row.country,
      jobsCount: row.jobsCount,
    }));

  // تخصصات المدينة — روابط داخلية لصفحات تخصص×مدينة، وبتخلي الزائر يلاقي
  // صفحة تانية يروحها بدل ما يخرج من الموقع.
  const index = await getComboIndex();
  const specialties = index.entries
    .filter((entry) => entry.city === city)
    .slice(0, 10)
    .map((entry) => ({
      specialty: entry.category,
      specialtyPath: entry.specialtyPath,
      cityPath: entry.cityPath,
      path: entry.path,
      jobsCount: entry.jobsCount,
    }));

  res.json({
    data: {
      city,
      slug: toCitySlug(city),
      country: match.country,
      jobsCount: total,
      remoteCount: remote,
      jobs: jobs.map(toJobCard),
      siblings,
      specialties,
    },
  });
});

/** GET /api/companies — الشركات اللي عندها وظائف */
metaRouter.get('/companies', async (_req, res) => {
  const companies = await prisma.company.findMany({
    where: { jobs: { some: activeJobWhere() } },
    orderBy: { jobs: { _count: 'desc' } },
    take: 60,
    select: {
      name: true,
      slug: true,
      industry: true,
      logoUrl: true,
      _count: { select: { jobs: { where: activeJobWhere() } } },
    },
  });

  res.json({
    data: companies.map(({ _count, ...company }) => ({ ...company, jobsCount: _count.jobs })),
  });
});

/** GET /api/companies/:slug — صفحة شركة: بياناتها + وظائفها */
metaRouter.get('/companies/:slug', async (req, res) => {
  const company = await prisma.company.findUnique({
    where: { slug: req.params.slug },
    select: {
      id: true,
      name: true,
      slug: true,
      industry: true,
      size: true,
      website: true,
      logoUrl: true,
    },
  });

  if (!company) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  const [jobs, total, latestPostedAt] = await Promise.all([
    prisma.job.findMany({
      where: withActiveJobs({ companyId: company.id }),
      orderBy: [{ score: 'desc' }, { postedAt: 'desc' }],
      take: 20,
      select: jobCardSelect,
    }),
    prisma.job.count({ where: withActiveJobs({ companyId: company.id }) }),
    prisma.job.findFirst({
      where: withActiveJobs({ companyId: company.id, postedAt: { not: null } }),
      orderBy: { postedAt: 'desc' },
      select: { postedAt: true },
    }),
  ]);

  res.json({
    data: {
      ...company,
      jobsCount: total,
      lastPostedAt: latestPostedAt?.postedAt ?? null,
      jobs: jobs.map(toJobCard),
    },
  });
});

/** GET /api/skills — أكتر المهارات طلبًا */
metaRouter.get('/skills', async (_req, res) => {
  const rows = await prisma.jobSkill.groupBy({
    by: ['skillId'],
    where: { job: { is: activeJobWhere() } },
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
  const [jobs, companies, remote, withSalary, newToday, categories, sources, remoteRegions] =
    await Promise.all([
    prisma.job.count({ where: activeJobWhere() }),
    prisma.company.count({ where: { jobs: { some: activeJobWhere() } } }),
    prisma.job.count({ where: { AND: [activeJobWhere(), { isRemote: true }] } }),
    prisma.job.count({
      where: {
        AND: [
          activeJobWhere(),
          { OR: [{ salaryMin: { not: null } }, { salaryMax: { not: null } }] },
        ],
      },
    }),
    prisma.job.count({ where: { AND: [activeJobWhere(), { createdAt: { gte: dayAgo } }] } }),
    prisma.category.count(),
    prisma.source.findMany({ select: { key: true, name: true, lastRunAt: true, lastStatus: true } }),
    prisma.job.groupBy({
      by: ['remoteRegion'],
      where: { isRemote: true, remoteRegion: { not: null }, AND: [activeJobWhere()] },
      _count: { _all: true },
    }),
  ]);

  res.json({
    data: {
      jobs,
      companies,
      remote,
      withSalary,
      newToday,
      categories,
      sources,
      remoteRegions: Object.fromEntries(
        remoteRegions.map((row) => [row.remoteRegion, row._count._all]),
      ),
    },
  });
});
