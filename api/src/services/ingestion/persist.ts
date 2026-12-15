import { Prisma } from '@prisma/client';
import { prisma } from '../../db';
import { slugify } from '../../lib/slug';
import { computeJobScore } from './score';
import { CATEGORIES } from './taxonomy';
import type { NormalizedJob } from './normalize';

/**
 * كتابة دفعة وظائف كاملة في عدد ثابت من الاستعلامات.
 *
 * ليه؟ الطريقة القديمة (وظيفة ورا وظيفة) كانت بتعمل ~5 رحلات للداتابيز لكل
 * وظيفة: شركة، تصنيف، بحث بالمفتاح، بحث بالبصمة، إنشاء، مهارات. على Postgres
 * في السحابة كل رحلة بتتكلف زمن شبكة، فالباتش الواحد (٣٤٠٠ وظيفة) كان بياخد
 * وقت طويل جدًا. هنا كل حاجة بتتقرأ وتتكتب بمجموعة واحدة لكل مصدر:
 *
 *   1. الشركات: قراءة واحدة + إنشاء واحد
 *   2. التصنيفات: قراءة واحدة (مرة في التشغيل) + إنشاء واحد
 *   3. الموجود من نفس المصدر: قراءة واحدة
 *   4. بصمات التكرار الموجودة: قراءة واحدة
 *   5. الإنشاء: createMany واحدة
 *   6. المهارات: قراءة + إنشاء + ربط بـ createMany
 *   7. التحديثات: $transaction مقسّمة على دفعات
 *
 * النتيجة نفس نتيجة المسار القديم بالحرف: نفس القرار (تحديث / تكرار / جديد)،
 * ونفس الزيادة في عدّاد التكرار — بس من غير رحلة شبكة لكل وظيفة.
 */

export interface PersistStats {
  created: number;
  updated: number;
  duplicates: number;
}

export interface PersistContext {
  sourceId: string;
  sourceType: string;
  now?: Date;
}

/** كاش على مستوى التشغيل الواحد: الشركات والتصنيفات والمهارات بتتقرأ مرة واحدة */
export class IngestCaches {
  readonly companies = new Map<string, string>();
  readonly categories = new Map<string, string>();
  readonly skills = new Map<string, string>();
  categoriesLoaded = false;
}

/** شكل الصف اللي بنحدّثه لما نلاقي نفس الوظيفة من مصدر تاني */
interface DuplicateTarget {
  id: string;
  score: number;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  salaryPeriod: string | null;
  city: string | null;
  country: string | null;
  isRemote: boolean;
  remoteRegion: string | null;
  description: string;
}

const UPDATE_CHUNK = 100;
const CATEGORY_BY_SLUG = new Map(CATEGORIES.map((category) => [category.slug, category]));

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/**
 * إنشاء مجموعة صفوف مرة واحدة، ولو حصل تصادم (تشغيل تاني بيكتب نفس الصفوف في
 * نفس اللحظة) بنكمل صف ورا صف ونتخطى اللي اتعمل بالفعل.
 */
async function createManyTolerant<TRow>(
  createMany: (rows: TRow[]) => Promise<unknown>,
  createOne: (row: TRow) => Promise<unknown>,
  rows: TRow[],
): Promise<void> {
  if (!rows.length) return;

  try {
    await createMany(rows);
    return;
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
  }

  for (const row of rows) {
    try {
      await createOne(row);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }
}

function companySlugFor(job: NormalizedJob): string {
  return slugify(job.company) || `company-${job.fingerprint.slice(0, 8)}`;
}

function categoryDefFor(job: NormalizedJob) {
  return CATEGORY_BY_SLUG.get(job.categorySlug) ?? CATEGORIES.at(-1)!;
}

function scoreFor(job: NormalizedJob, sourceType: string): number {
  return computeJobScore({
    title: job.title,
    description: job.description,
    city: job.city,
    isRemote: job.isRemote,
    employmentType: job.employmentType,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    skillsCount: job.skills.length,
    postedAt: job.postedAt,
    sourceType,
  });
}

async function ensureCompanies(
  jobs: NormalizedJob[],
  caches: IngestCaches,
): Promise<Map<string, string>> {
  const missing = new Map<string, string>();
  for (const job of jobs) {
    const slug = companySlugFor(job);
    if (!caches.companies.has(slug)) missing.set(slug, job.company);
  }
  if (!missing.size) return caches.companies;

  const existing = await prisma.company.findMany({
    where: { slug: { in: [...missing.keys()] } },
    select: { id: true, slug: true },
  });
  for (const row of existing) {
    caches.companies.set(row.slug, row.id);
    missing.delete(row.slug);
  }

  const toCreate = [...missing.entries()].map(([slug, name]) => ({ slug, name }));
  await createManyTolerant(
    (rows) => prisma.company.createMany({ data: rows }),
    (row) => prisma.company.create({ data: row }),
    toCreate,
  );

  if (toCreate.length) {
    const created = await prisma.company.findMany({
      where: { slug: { in: toCreate.map((row) => row.slug) } },
      select: { id: true, slug: true },
    });
    for (const row of created) caches.companies.set(row.slug, row.id);
  }

  return caches.companies;
}

async function ensureCategories(
  jobs: NormalizedJob[],
  caches: IngestCaches,
): Promise<Map<string, string>> {
  if (!caches.categoriesLoaded) {
    const rows = await prisma.category.findMany({ select: { id: true, slug: true } });
    for (const row of rows) caches.categories.set(row.slug, row.id);
    caches.categoriesLoaded = true;
  }

  const needed = new Set(jobs.map((job) => categoryDefFor(job).slug));
  const toCreate = [...needed]
    .filter((slug) => !caches.categories.has(slug))
    .map((slug) => {
      const def = CATEGORY_BY_SLUG.get(slug)!;
      return { slug: def.slug, name: def.name, icon: def.icon, order: CATEGORIES.indexOf(def) };
    });

  await createManyTolerant(
    (rows) => prisma.category.createMany({ data: rows }),
    (row) => prisma.category.create({ data: row }),
    toCreate,
  );

  if (toCreate.length) {
    const created = await prisma.category.findMany({
      where: { slug: { in: toCreate.map((row) => row.slug) } },
      select: { id: true, slug: true },
    });
    for (const row of created) caches.categories.set(row.slug, row.id);
  }

  return caches.categories;
}

async function ensureSkills(
  names: string[],
  caches: IngestCaches,
): Promise<Map<string, string>> {
  const missing = names.filter((name) => !caches.skills.has(name));
  if (!missing.length) return caches.skills;

  const existing = await prisma.skill.findMany({
    where: { name: { in: missing } },
    select: { id: true, name: true },
  });
  for (const row of existing) caches.skills.set(row.name, row.id);

  const known = new Set([...caches.skills.keys()]);
  const toCreate = missing
    .filter((name) => !known.has(name))
    .map((name) => ({ name, slug: slugify(name) || `skill-${name.length}` }));

  await createManyTolerant(
    (rows) => prisma.skill.createMany({ data: rows }),
    (row) => prisma.skill.create({ data: row }),
    toCreate,
  );

  if (toCreate.length) {
    const created = await prisma.skill.findMany({
      where: { name: { in: toCreate.map((row) => row.name) } },
      select: { id: true, name: true },
    });
    for (const row of created) caches.skills.set(row.name, row.id);
  }

  return caches.skills;
}

/** تحديثات كتير في رحلة واحدة: $transaction بتتبعت كدفعة واحدة للداتابيز */
async function runUpdates(updates: Array<{ id: string; data: Prisma.JobUncheckedUpdateInput }>): Promise<void> {
  for (let index = 0; index < updates.length; index += UPDATE_CHUNK) {
    const chunk = updates.slice(index, index + UPDATE_CHUNK);
    await prisma.$transaction(
      chunk.map((update) => prisma.job.update({ where: { id: update.id }, data: update.data })),
    );
  }
}

/** بيانات تحديث الوظيفة اللي شوفناها قبل كده من نفس المصدر */
function sameSourceUpdateData(
  job: NormalizedJob,
  existing: { description: string; descriptionHtml: string | null; postedAt: Date | null; score: number },
  score: number,
  now: Date,
): Prisma.JobUncheckedUpdateInput {
  const betterDescription =
    job.description.length > existing.description.length ? job.description : undefined;

  return {
    title: job.title,
    description: betterDescription ?? existing.description,
    descriptionHtml: job.descriptionHtml ?? existing.descriptionHtml,
    // نفس المصدر: القيم الجديدة بتغلب، عشان أي تصحيح في التطبيع يوصل للصفوف القديمة
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    currency: job.currency,
    salaryPeriod: job.salaryPeriod,
    city: job.city,
    country: job.country,
    isRemote: job.isRemote,
    remoteRegion: job.remoteRegion,
    postedAt: existing.postedAt ?? job.postedAt,
    score: Math.max(existing.score, score),
    lastSeenAt: now,
  };
}

/**
 * نفس الوظيفة من مصدر تاني: بنزوّد عدّاد التكرار على الصف الأصلي، وبندمج
 * البيانات الناقصة. بيعدّل الهدف نفسه في الذاكرة كمان، عشان لو نفس البصمة
 * اتكررت تاني في نفس الدفعة، الدمج يبني على اللي قبله مش على الحالة القديمة.
 */
function applyDuplicate(
  target: DuplicateTarget,
  job: NormalizedJob,
  score: number,
  now: Date,
): Prisma.JobUncheckedUpdateInput {
  const merged = {
    score: Math.max(target.score, score),
    salaryMin: target.salaryMin ?? job.salaryMin,
    salaryMax: target.salaryMax ?? job.salaryMax,
    currency: target.currency ?? job.currency,
    salaryPeriod: target.salaryPeriod ?? job.salaryPeriod,
    city: target.city ?? job.city,
    country: target.country ?? job.country,
    // الدمج بيكمّل الفاضي بس. أي حقل عنده قيمة بيتساب زي ما هو — مفيش مصدر
    // جديد بيغيّر بيانات إعلان موجود (١٥ ديسمبر، قرار المالك).
    isRemote: target.isRemote,
    remoteRegion: target.remoteRegion ?? job.remoteRegion,
    description: target.description.trim().length ? target.description : job.description,
  };

  Object.assign(target, merged);

  return { duplicateOf: { increment: 1 }, lastSeenAt: now, ...merged };
}

export async function persistJobsBatch(
  jobs: NormalizedJob[],
  context: PersistContext,
  caches: IngestCaches = new IngestCaches(),
): Promise<PersistStats> {
  const stats: PersistStats = { created: 0, updated: 0, duplicates: 0 };
  if (!jobs.length) return stats;

  const now = context.now ?? new Date();
  const companies = await ensureCompanies(jobs, caches);
  const categories = await ensureCategories(jobs, caches);

  // 1) الموجود من نفس المصدر (نفس sourceId و externalId) → تحديث
  const existing = await prisma.job.findMany({
    where: { sourceId: context.sourceId, externalId: { in: [...new Set(jobs.map((job) => job.externalId))] } },
    select: {
      id: true,
      externalId: true,
      description: true,
      descriptionHtml: true,
      postedAt: true,
      score: true,
    },
  });
  const existingByExternal = new Map(existing.map((row) => [row.externalId as string, row]));

  // 2) بصمات التكرار الموجودة من أي مصدر — الأقدم هو اللي بيكسب
  const fresh = jobs.filter((job) => !existingByExternal.has(job.externalId));
  const fingerprints = [...new Set(fresh.map((job) => job.fingerprint))];
  const duplicateRows = fingerprints.length
    ? await prisma.job.findMany({
        where: { fingerprint: { in: fingerprints } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          fingerprint: true,
          score: true,
          salaryMin: true,
          salaryMax: true,
          currency: true,
          salaryPeriod: true,
          city: true,
          country: true,
          isRemote: true,
          remoteRegion: true,
          description: true,
        },
      })
    : [];

  const duplicateByFingerprint = new Map<string, DuplicateTarget>();
  for (const row of duplicateRows) {
    if (duplicateByFingerprint.has(row.fingerprint)) continue;
    duplicateByFingerprint.set(row.fingerprint, {
      id: row.id,
      score: row.score,
      salaryMin: row.salaryMin,
      salaryMax: row.salaryMax,
      currency: row.currency,
      salaryPeriod: row.salaryPeriod,
      city: row.city,
      country: row.country,
      isRemote: row.isRemote,
      remoteRegion: row.remoteRegion,
      description: row.description,
    });
  }

  // 3) القرار لكل وظيفة — نفس ترتيب المسار القديم بالحرف
  const sameSourceUpdates: Array<{ id: string; data: Prisma.JobUncheckedUpdateInput }> = [];
  const duplicateUpdates: Array<{ id: string; data: Prisma.JobUncheckedUpdateInput }> = [];
  const toCreate: Array<{ job: NormalizedJob; score: number; companyId: string; categoryId: string }> = [];
  /** البصمة → الوظيفة اللي كسبت في نفس الدفعة (اللي هتتعمل) */
  const batchWinners = new Map<string, NormalizedJob>();
  const pendingDuplicates: Array<{ winner: NormalizedJob; job: NormalizedJob; score: number }> = [];

  for (const job of jobs) {
    const score = scoreFor(job, context.sourceType);

    const existingJob = existingByExternal.get(job.externalId);
    if (existingJob) {
      sameSourceUpdates.push({ id: existingJob.id, data: sameSourceUpdateData(job, existingJob, score, now) });
      stats.updated += 1;
      continue;
    }

    const duplicate = duplicateByFingerprint.get(job.fingerprint);
    if (duplicate) {
      duplicateUpdates.push({ id: duplicate.id, data: applyDuplicate(duplicate, job, score, now) });
      stats.duplicates += 1;
      continue;
    }

    const winner = batchWinners.get(job.fingerprint);
    if (winner) {
      // نفس الوظيفة من مصدر تاني في نفس الدفعة: الصف الأول بيتعمل، والباقي بيتحسب تكرار
      pendingDuplicates.push({ winner, job, score });
      continue;
    }

    batchWinners.set(job.fingerprint, job);
    toCreate.push({
      job,
      score,
      companyId: companies.get(companySlugFor(job))!,
      categoryId: categories.get(categoryDefFor(job).slug)!,
    });
  }

  // 4) الوظائف الجديدة: كتابة واحدة، وبعدها قراءة واحدة عشان نعرف الـ id للمهارات
  const createdIds = new Map<string, string>();
  if (toCreate.length) {
    const rows = toCreate.map(({ job, score, companyId, categoryId }) => ({
      slug: job.slug,
      title: job.title,
      description: job.description,
      descriptionHtml: job.descriptionHtml,
      companyId,
      categoryId,
      city: job.city,
      country: job.country,
      isRemote: job.isRemote,
      remoteRegion: job.remoteRegion,
      employmentType: job.employmentType,
      seniority: job.seniority,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      currency: job.currency,
      salaryPeriod: job.salaryPeriod,
      sourceId: context.sourceId,
      sourceUrl: job.sourceUrl,
      externalId: job.externalId,
      fingerprint: job.fingerprint,
      score,
      postedAt: job.postedAt,
      lastSeenAt: now,
    })) satisfies Prisma.JobCreateManyInput[];

    await createManyTolerant(
      (data) => prisma.job.createMany({ data }),
      (row) => prisma.job.create({ data: row }),
      rows,
    );

    const created = await prisma.job.findMany({
      where: { sourceId: context.sourceId, externalId: { in: toCreate.map(({ job }) => job.externalId) } },
      select: { id: true, externalId: true },
    });
    for (const row of created) createdIds.set(row.externalId as string, row.id);
    stats.created = createdIds.size;

    // 5) المهارات: قراءة واحدة + إنشاء واحد + ربط واحد
    const skillNames = [...new Set(toCreate.flatMap(({ job }) => job.skills))];
    if (skillNames.length) {
      const skillIds = await ensureSkills(skillNames, caches);
      const links: Prisma.JobSkillCreateManyInput[] = [];
      for (const { job } of toCreate) {
        const jobId = createdIds.get(job.externalId);
        if (!jobId) continue;
        for (const name of new Set(job.skills)) {
          const skillId = skillIds.get(name);
          if (skillId) links.push({ jobId, skillId });
        }
      }
      await createManyTolerant(
        (data) => prisma.jobSkill.createMany({ data }),
        (row) => prisma.jobSkill.create({ data: row }),
        links,
      );
    }
  }

  // 6) التكرار جوه نفس الدفعة: بقى عنده id دلوقتي، فبنزوّد عدّاده هو كمان
  const batchTargets = new Map<string, DuplicateTarget>();
  for (const pending of pendingDuplicates) {
    const winnerId = createdIds.get(pending.winner.externalId);
    if (!winnerId) continue;

    let target = batchTargets.get(winnerId);
    if (!target) {
      target = {
        id: winnerId,
        score: scoreFor(pending.winner, context.sourceType),
        salaryMin: pending.winner.salaryMin,
        salaryMax: pending.winner.salaryMax,
        currency: pending.winner.currency,
        salaryPeriod: pending.winner.salaryPeriod,
        city: pending.winner.city,
        country: pending.winner.country,
        isRemote: pending.winner.isRemote,
        remoteRegion: pending.winner.remoteRegion,
        description: pending.winner.description,
      };
      batchTargets.set(winnerId, target);
    }

    duplicateUpdates.push({
      id: winnerId,
      data: applyDuplicate(target, pending.job, pending.score, now),
    });
    stats.duplicates += 1;
  }

  // 7) التحديثات
  await runUpdates(sameSourceUpdates);
  await runUpdates(duplicateUpdates);

  return stats;
}
