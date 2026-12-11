import { prisma } from '../db';
import { isLocalCity, priorityRank } from '../lib/cities';
import { COMBO_SITEMAP_MIN_JOBS, cityPathSlug, comboPath, specialtyPathSlug } from '../lib/combos';

export interface CategoryRef {
  slug: string;
  name: string;
  icon: string | null;
}

export interface ComboEntry {
  /** التصنيف (التخصص) */
  category: CategoryRef;
  /** جزء الـ URL العربي للتخصص */
  specialtyPath: string;
  city: string;
  /** جزء الـ URL العربي للمدينة */
  cityPath: string;
  /** المسار الكامل، مثال: /وظائف/محاسبة-ومالية/المنصورة */
  path: string;
  jobsCount: number;
}

export interface ComboIndex {
  entries: ComboEntry[];
  categories: CategoryRef[];
  /** المدن اللي فيها وظائف في المنطقة، مرتبة بالأولوية بعدين بالعدد */
  cities: Array<{ city: string; jobsCount: number }>;
}

/** الكاش في الذاكرة، الفهرس بيتحسب من الداتا كلها، فمش منطقي نعمله لكل طلب. */
const CACHE_TTL_MS = 10 * 60 * 1000;
let cache: { at: number; value: Promise<ComboIndex> } | null = null;

export function invalidateComboIndex(): void {
  cache = null;
}

export function getComboIndex(): Promise<ComboIndex> {
  const now = Date.now();
  if (cache && now - cache.at < CACHE_TTL_MS) return cache.value;

  const value = buildComboIndex().catch((error: unknown) => {
    cache = null;
    throw error;
  });
  cache = { at: now, value };
  return value;
}

/**
 * فهرس صفحات تخصص×مدينة.
 *
 * استعلام واحد على مستوى الداتا كلها (groupBy على المدينة والتصنيف)، بدل ما
 * نسأل عن كل تركيبة لوحدها. التركيبات اللي مالهاش وظايف مش بتدخل الفهرس
 * خالص، فمفيش صفحات فاضية بتتولد.
 */
async function buildComboIndex(): Promise<ComboIndex> {
  const [categories, groups] = await Promise.all([
    prisma.category.findMany({
      select: { id: true, slug: true, name: true, icon: true },
      orderBy: { order: 'asc' },
    }),
    prisma.job.groupBy({
      by: ['city', 'country', 'categoryId'],
      where: { city: { not: null }, categoryId: { not: null } },
      _count: { _all: true },
    }),
  ]);

  const categoryById = new Map<string, CategoryRef>();
  for (const category of categories) {
    categoryById.set(category.id, { slug: category.slug, name: category.name, icon: category.icon });
  }

  interface Bucket {
    city: string;
    category: CategoryRef;
    jobsCount: number;
    local: boolean;
  }

  const buckets = new Map<string, Bucket>();
  const cityTotals = new Map<string, { city: string; jobsCount: number; local: boolean }>();

  for (const group of groups) {
    const city = group.city?.trim();
    if (!city || !group.categoryId) continue;
    const category = categoryById.get(group.categoryId);
    if (!category) continue;

    const count = group._count._all;
    const local = isLocalCity(city, group.country);

    const key = `${city}\u0000${category.slug}`;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.jobsCount += count;
      bucket.local = bucket.local || local;
    } else {
      buckets.set(key, { city, category, jobsCount: count, local });
    }

    const total = cityTotals.get(city);
    if (total) {
      total.jobsCount += count;
      total.local = total.local || local;
    } else {
      cityTotals.set(city, { city, jobsCount: count, local });
    }
  }

  const entries: ComboEntry[] = [...buckets.values()]
    .filter((bucket) => bucket.local && bucket.jobsCount >= COMBO_SITEMAP_MIN_JOBS)
    .map((bucket) => ({
      category: bucket.category,
      specialtyPath: specialtyPathSlug(bucket.category),
      city: bucket.city,
      cityPath: cityPathSlug(bucket.city),
      path: comboPath(bucket.category, bucket.city),
      jobsCount: bucket.jobsCount,
    }))
    .sort(
      (a, b) =>
        priorityRank(a.city) - priorityRank(b.city) ||
        b.jobsCount - a.jobsCount ||
        a.city.localeCompare(b.city, 'ar'),
    );

  const cities = [...cityTotals.values()]
    .filter((row) => row.local)
    .map(({ city, jobsCount }) => ({ city, jobsCount }))
    .sort(
      (a, b) =>
        priorityRank(a.city) - priorityRank(b.city) ||
        b.jobsCount - a.jobsCount ||
        a.city.localeCompare(b.city, 'ar'),
    );

  return {
    entries,
    categories: categories.map(({ slug, name, icon }) => ({ slug, name, icon })),
    cities,
  };
}
