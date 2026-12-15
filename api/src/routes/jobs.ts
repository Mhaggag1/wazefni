import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../db';
import { activeJobWhere, isJobActive, withActiveJobs } from '../lib/job-visibility';
import { jobListQuerySchema, paginateMeta } from '../lib/query';

export const jobsRouter = Router();

export const jobCardSelect = {
  id: true,
  slug: true,
  title: true,
  city: true,
  country: true,
  isRemote: true,
  remoteRegion: true,
  employmentType: true,
  seniority: true,
  salaryMin: true,
  salaryMax: true,
  currency: true,
  salaryPeriod: true,
  postedAt: true,
  score: true,
  company: { select: { name: true, slug: true, logoUrl: true } },
  category: { select: { name: true, slug: true, icon: true } },
  source: { select: { key: true, name: true } },
  _count: { select: { skills: true } },
} satisfies Prisma.JobSelect;

type JobCardRow = Prisma.JobGetPayload<{ select: typeof jobCardSelect }>;

export function toJobCard(job: JobCardRow) {
  const { _count, ...rest } = job;
  return { ...rest, skillsCount: _count.skills };
}

/** GET /api/jobs — بحث وفلترة وترتيب مع pagination */
jobsRouter.get('/', async (req, res) => {
  const parsed = jobListQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'invalid_query',
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  const {
    q,
    sourceUrl,
    city,
    category,
    type,
    seniority,
    skill,
    remote,
    remoteRegion,
    salaryMin,
    postedWithin,
    sort,
    page,
    limit,
  } = parsed.data;

  // الوظائف المنتهية (عدّت عليها JOB_TTL_DAYS من آخر ظهور) مش بتظهر في القوائم
  const filters: Prisma.JobWhereInput[] = [activeJobWhere()];

  if (sourceUrl) filters.push({ sourceUrl: { equals: sourceUrl } });

  if (q) {
    filters.push({
      OR: [
        { title: { contains: q } },
        { description: { contains: q } },
        { company: { name: { contains: q } } },
      ],
    });
  }
  if (city) filters.push({ city: { contains: city } });
  if (category) filters.push({ category: { slug: category } });
  if (type) filters.push({ employmentType: type });
  if (seniority) filters.push({ seniority });
  if (remote === 'true') filters.push({ isRemote: true });
  if (remoteRegion) filters.push({ remoteRegion });
  if (salaryMin) {
    filters.push({
      OR: [{ salaryMax: { gte: salaryMin } }, { salaryMin: { gte: salaryMin } }],
    });
  }
  if (postedWithin) {
    filters.push({ postedAt: { gte: new Date(Date.now() - postedWithin * 86_400_000) } });
  }
  if (skill) {
    filters.push({ skills: { some: { skill: { slug: skill } } } });
  }

  const where: Prisma.JobWhereInput = { AND: filters };

  const orderBy: Prisma.JobOrderByWithRelationInput[] =
    sort === 'latest'
      ? [{ postedAt: 'desc' }, { score: 'desc' }]
      : sort === 'salary'
        ? [{ salaryMax: 'desc' }, { salaryMin: 'desc' }, { score: 'desc' }]
        : [{ score: 'desc' }, { postedAt: 'desc' }];

  const [total, jobs] = await Promise.all([
    prisma.job.count({ where }),
    prisma.job.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      select: jobCardSelect,
    }),
  ]);

  res.json({
    data: jobs.map(toJobCard),
    meta: paginateMeta(page, limit, total),
  });
});

/** GET /api/jobs/:slug — تفاصيل الوظيفة + وظائف مشابهة */
jobsRouter.get('/:slug', async (req, res) => {
  const job = await prisma.job.findUnique({
    where: { slug: req.params.slug },
    include: {
      company: true,
      category: true,
      source: { select: { key: true, name: true } },
      skills: { include: { skill: true } },
    },
  });

  // الوظيفة المنتهية بترجع 404 — نفس اللي بيحصل للوظيفة اللي اتشالت من المصدر
  if (!job || !isJobActive(job)) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  const [similar, companyOpenJobs] = await Promise.all([
    prisma.job.findMany({
      where: withActiveJobs({
        id: { not: job.id },
        OR: [{ categoryId: job.categoryId }, { city: job.city }],
      }),
      orderBy: [{ score: 'desc' }, { postedAt: 'desc' }],
      take: 6,
      select: jobCardSelect,
    }),
    prisma.job.count({ where: withActiveJobs({ companyId: job.companyId, id: { not: job.id } }) }),
  ]);

  // fire-and-forget — مش مهم يفشل.
  // طلبات الرندر وقت البيلد (prerender) مش زيارات حقيقية، فمش بنزوّد العدّاد بيها.
  if (req.header('x-wazefni-prerender') !== '1') {
    prisma.job.update({ where: { id: job.id }, data: { views: { increment: 1 } } }).catch(() => {});
  }

  res.json({
    data: {
      ...job,
      skills: job.skills.map((entry) => entry.skill),
      companyOpenJobs,
      similar: similar.map(toJobCard),
    },
  });
});
