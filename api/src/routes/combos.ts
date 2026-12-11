import { Router } from 'express';
import { prisma } from '../db';
import { toCitySlug } from '../lib/city-slug';
import { matchCity, matchSpecialty } from '../lib/combos';
import { getComboIndex } from '../services/combos';
import { jobCardSelect, toJobCard } from './jobs';

export const combosRouter = Router();

/**
 * GET /api/combos، كل صفحات تخصص×مدينة اللي فيها وظايف فعلاً.
 *
 * الـ web بيستخدمها في الـ prerender وفي روابط "تخصصات تانية في نفس المدينة".
 */
combosRouter.get('/', async (_req, res) => {
  const index = await getComboIndex();
  res.json({
    data: index.entries.map((entry) => ({
      specialty: entry.category,
      specialtyPath: entry.specialtyPath,
      city: entry.city,
      cityPath: entry.cityPath,
      path: entry.path,
      jobsCount: entry.jobsCount,
    })),
  });
});

/**
 * GET /api/combos/:specialty/:city، صفحة تخصص في مدينة.
 *
 * بيرجّع 404 لو التركيبة مالهاش ولا وظيفة، عشان الصفحة متبقاش صفحة فاضية
 * بتقول "مفيش نتائج" لجوجل.
 */
combosRouter.get('/:specialty/:city', async (req, res) => {
  const index = await getComboIndex();
  const category = matchSpecialty(index.categories, req.params.specialty);
  const city = matchCity(
    index.cities.map((row) => row.city),
    req.params.city,
  );

  if (!category || !city) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  const categoryRow = await prisma.category.findUnique({
    where: { slug: category.slug },
    select: { id: true },
  });
  if (!categoryRow) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  const where = { city, categoryId: categoryRow.id };

  const [total, jobs] = await Promise.all([
    prisma.job.count({ where }),
    prisma.job.findMany({
      where,
      orderBy: [{ postedAt: 'desc' }, { score: 'desc' }],
      take: 20,
      select: jobCardSelect,
    }),
  ]);

  if (total === 0) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  const toLink = (entry: (typeof index.entries)[number]) => ({
    specialty: entry.category,
    specialtyPath: entry.specialtyPath,
    cityPath: entry.cityPath,
    path: entry.path,
    city: entry.city,
    jobsCount: entry.jobsCount,
  });

  const sameCity = index.entries
    .filter((entry) => entry.city === city && entry.category.slug !== category.slug)
    .slice(0, 8)
    .map(toLink);

  const sameSpecialty = index.entries
    .filter((entry) => entry.category.slug === category.slug && entry.city !== city)
    .slice(0, 8)
    .map(toLink);

  res.json({
    data: {
      specialty: category,
      city,
      citySlug: toCitySlug(city),
      jobsCount: total,
      jobs: jobs.map(toJobCard),
      sameCity,
      sameSpecialty,
    },
  });
});
