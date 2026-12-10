import type { Prisma } from '@prisma/client';
import { prisma } from '../../db';
import { slugify } from '../../lib/slug';
import { normalizeRawJob } from './normalize';
import { computeJobScore } from './score';
import { adzunaSource } from './sources/adzuna';
import { ashbySource, greenhouseSource, leverSource, workableSource } from './sources/ats';
import { careerjetSource } from './sources/careerjet';
import { joobleSource } from './sources/jooble';
import { jsearchSource } from './sources/jsearch';
import { remoteOkSource } from './sources/remoteok';
import { CATEGORIES, SKILL_NAMES } from './taxonomy';
import type { JobSource } from './types';

export const ALL_SOURCES: JobSource[] = [
  adzunaSource,
  joobleSource,
  jsearchSource,
  remoteOkSource,
  careerjetSource,
  greenhouseSource,
  leverSource,
  ashbySource,
  workableSource,
];

export interface SourceRunResult {
  source: string;
  fetched: number;
  created: number;
  updated: number;
  duplicates: number;
  skipped: number;
  errors: number;
  durationMs: number;
  status: 'ok' | 'error' | 'skipped';
  message?: string;
}

const CATEGORY_BY_SLUG = new Map(CATEGORIES.map((category) => [category.slug, category]));

/** المصادر الجاهزة للتشغيل: اللي مفاتيحه موجودة بس — مفيش أي بيانات تجريبية */
export function selectSources(only?: string[]): JobSource[] {
  return ALL_SOURCES.filter((source) =>
    only?.length ? only.includes(source.key) : source.isConfigured(),
  );
}

export async function runIngestion(
  options: { only?: string[]; prune?: boolean } = {},
): Promise<SourceRunResult[]> {
  const sources = selectSources(options.only);
  const results: SourceRunResult[] = [];

  for (const source of sources) {
    results.push(await runSource(source));
  }

  if (options.prune !== false) {
    await pruneStaleJobs();
  }

  return results;
}

async function runSource(source: JobSource): Promise<SourceRunResult> {
  const startedAt = Date.now();
  const record = await prisma.source.upsert({
    where: { key: source.key },
    update: { name: source.name, type: source.type },
    create: { key: source.key, name: source.name, type: source.type },
  });

  const result: SourceRunResult = {
    source: source.key,
    fetched: 0,
    created: 0,
    updated: 0,
    duplicates: 0,
    skipped: 0,
    errors: 0,
    durationMs: 0,
    status: 'ok',
  };

  // مصدر من غير مفاتيح: منسجّلش له تشغيل ناجح وهمي — بنعلّمه skipped
  if (!source.isConfigured()) {
    result.status = 'skipped';
    result.message = 'المفاتيح مش متظبطة';
    result.durationMs = Date.now() - startedAt;
    await prisma.source.update({
      where: { id: record.id },
      data: { lastRunAt: new Date(), lastStatus: 'skipped', lastError: null },
    });
    console.log(`[ingest:${source.key}] skipped — مفاتيحه مش موجودة`);
    return result;
  }

  try {
    const rawJobs = await source.fetchJobs();
    result.fetched = rawJobs.length;
    console.log(`[ingest:${source.key}] fetched ${rawJobs.length} jobs`);

    for (const raw of rawJobs) {
      try {
        const job = normalizeRawJob(raw);
        const outcome = await persistJob(job, record.id, source.type);
        result[outcome] += 1;
      } catch (error) {
        result.errors += 1;
        if (result.errors <= 3) {
          console.warn(`[ingest:${source.key}] skipped job:`, (error as Error).message);
        }
      }
    }

    result.status = 'ok';
  } catch (error) {
    result.status = 'error';
    result.message = (error as Error).message;
    console.error(`[ingest:${source.key}] failed:`, result.message);
  }

  result.durationMs = Date.now() - startedAt;

  await prisma.source.update({
    where: { id: record.id },
    data: {
      lastRunAt: new Date(),
      lastStatus: result.status,
      lastError: result.status === 'error' ? result.message?.slice(0, 500) : null,
    },
  });

  const summary = `+${result.created} new, ~${result.updated} updated, ${result.duplicates} dup, ${result.errors} err`;
  console.log(`[ingest:${source.key}] done in ${result.durationMs}ms — ${summary}`);

  return result;
}

type Outcome = 'created' | 'updated' | 'duplicates' | 'skipped';

async function persistJob(
  job: ReturnType<typeof normalizeRawJob>,
  sourceId: string,
  sourceType: string,
): Promise<Outcome> {
  const companySlug = slugify(job.company) || `company-${job.fingerprint.slice(0, 8)}`;
  const company = await prisma.company.upsert({
    where: { slug: companySlug },
    update: {},
    create: { name: job.company, slug: companySlug },
  });

  const categoryDef = CATEGORY_BY_SLUG.get(job.categorySlug) ?? CATEGORIES.at(-1)!;
  const category = await prisma.category.upsert({
    where: { slug: categoryDef.slug },
    update: {},
    create: {
      slug: categoryDef.slug,
      name: categoryDef.name,
      icon: categoryDef.icon,
      order: CATEGORIES.indexOf(categoryDef),
    },
  });

  const score = computeJobScore({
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

  // 1) نفس الإعلان من نفس المصدر → تحديث
  const sameSourceJob = await prisma.job.findUnique({
    where: { sourceId_externalId: { sourceId, externalId: job.externalId } },
  });

  if (sameSourceJob) {
    const betterDescription =
      job.description.length > sameSourceJob.description.length ? job.description : undefined;

    await prisma.job.update({
      where: { id: sameSourceJob.id },
      data: {
        title: job.title,
        description: betterDescription ?? sameSourceJob.description,
        descriptionHtml: job.descriptionHtml ?? sameSourceJob.descriptionHtml,
        // نفس المصدر: القيم الجديدة بتغلب، عشان أي تصحيح في التطبيع يوصل للصفوف القديمة
        salaryMin: job.salaryMin,
        salaryMax: job.salaryMax,
        currency: job.currency,
        salaryPeriod: job.salaryPeriod,
        city: job.city,
        country: job.country,
        isRemote: job.isRemote,
        remoteRegion: job.remoteRegion,
        postedAt: sameSourceJob.postedAt ?? job.postedAt,
        score: Math.max(sameSourceJob.score, score),
        lastSeenAt: new Date(),
      },
    });

    return 'updated';
  }

  // 2) نفس الوظيفة من مصدر تاني → دمج بدون تكرار
  const duplicate = await prisma.job.findFirst({
    where: { fingerprint: job.fingerprint },
    orderBy: { createdAt: 'asc' },
  });

  if (duplicate) {
    await prisma.job.update({
      where: { id: duplicate.id },
      data: {
        duplicateOf: { increment: 1 },
        lastSeenAt: new Date(),
        score: Math.max(duplicate.score, score),
        salaryMin: duplicate.salaryMin ?? job.salaryMin,
        salaryMax: duplicate.salaryMax ?? job.salaryMax,
        currency: duplicate.currency ?? job.currency,
        salaryPeriod: duplicate.salaryPeriod ?? job.salaryPeriod,
        city: duplicate.city ?? job.city,
        country: duplicate.country ?? job.country,
        isRemote: duplicate.isRemote || job.isRemote,
        remoteRegion: duplicate.remoteRegion ?? job.remoteRegion,
        description:
          job.description.length > duplicate.description.length
            ? job.description
            : duplicate.description,
      },
    });
    return 'duplicates';
  }

  // 3) وظيفة جديدة
  const created = await prisma.job.create({
    data: {
      slug: job.slug,
      title: job.title,
      description: job.description,
      descriptionHtml: job.descriptionHtml,
      companyId: company.id,
      categoryId: category.id,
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
      sourceId,
      sourceUrl: job.sourceUrl,
      externalId: job.externalId,
      fingerprint: job.fingerprint,
      score,
      postedAt: job.postedAt,
      lastSeenAt: new Date(),
    } satisfies Prisma.JobUncheckedCreateInput,
  });

  const skillIds = await ensureSkills(job.skills);
  if (skillIds.length) {
    await prisma.jobSkill.createMany({
      data: skillIds.map((skillId) => ({ jobId: created.id, skillId })),
    });
  }

  return 'created';
}

const skillIdCache = new Map<string, string>();

async function ensureSkills(skills: string[]): Promise<string[]> {
  const ids: string[] = [];

  for (const name of skills) {
    const cached = skillIdCache.get(name);
    if (cached) {
      ids.push(cached);
      continue;
    }

    const slug = slugify(name) || `skill-${name.length}`;
    const skill = await prisma.skill.upsert({
      where: { name },
      update: {},
      create: { name, slug },
    });
    skillIdCache.set(name, skill.id);
    ids.push(skill.id);
  }

  return ids;
}

/** يمسح الوظائف اللي مش ظهرت في أي مصدر من 45 يوم (مع مراعاة إن الإعلان ممكن يكون اتقفل) */
export async function pruneStaleJobs(days = 45): Promise<number> {
  const cutoff = new Date(Date.now() - days * 86_400_000);
  const { count } = await prisma.job.deleteMany({
    where: { lastSeenAt: { lt: cutoff } },
  });
  if (count) console.log(`[ingest] pruned ${count} stale jobs`);
  return count;
}

export async function seedSkills(): Promise<number> {
  let created = 0;
  for (const name of SKILL_NAMES) {
    const slug = slugify(name);
    const exists = await prisma.skill.findUnique({ where: { slug } });
    if (!exists) {
      await prisma.skill.create({ data: { name, slug } });
      created += 1;
    }
  }
  return created;
}
