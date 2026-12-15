import { prisma } from '../../db';
import { env } from '../../env';
import { slugify } from '../../lib/slug';
import { normalizeRawJob, type NormalizedJob } from './normalize';
import { IngestCaches, persistJobsBatch, type PersistStats } from './persist';
import { acquireIngestLease, readIngestCursor, releaseIngestLease, writeIngestCursor } from './state';
import { adzunaSource } from './sources/adzuna';
import { ashbySource, greenhouseSource, leverSource, workableSource } from './sources/ats';
import { careerjetSource } from './sources/careerjet';
import { joobleSource } from './sources/jooble';
import { jsearchSource } from './sources/jsearch';
import { remoteOkSource } from './sources/remoteok';
import { smartRecruitersSource } from './sources/smartrecruiters';
import { SKILL_NAMES } from './taxonomy';
import type { JobSource, RawJob } from './types';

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
  smartRecruitersSource,
];

export interface SourceRunResult {
  source: string;
  fetched: number;
  /** عدد الوظائف اللي اتعالجت في التشغيل ده (مش بالضرورة كل اللي اتجابت) */
  processed: number;
  created: number;
  updated: number;
  duplicates: number;
  skipped: number;
  errors: number;
  durationMs: number;
  status: 'ok' | 'error' | 'skipped';
  message?: string;
}

export interface RunOptions {
  only?: string[];
  prune?: boolean;
  /** إيه اللي شغّل السحب: cron (مجدول) أو admin (يدوي من اللوحة) */
  trigger?: string;
  /** مصادر جاهزة — للاختبار والقياس من غير ما نلمس ALL_SOURCES */
  sources?: JobSource[];
}

/** المصادر الجاهزة للتشغيل: اللي مفاتيحه موجودة بس — مفيش أي بيانات تجريبية */
export function selectSources(only?: string[]): JobSource[] {
  return ALL_SOURCES.filter((source) =>
    only?.length ? only.includes(source.key) : source.isConfigured(),
  );
}

function emptyResult(source: JobSource): SourceRunResult {
  return {
    source: source.key,
    fetched: 0,
    processed: 0,
    created: 0,
    updated: 0,
    duplicates: 0,
    skipped: 0,
    errors: 0,
    durationMs: 0,
    status: 'ok',
  };
}

function applyStats(result: SourceRunResult, stats: PersistStats): void {
  result.created += stats.created;
  result.updated += stats.updated;
  result.duplicates += stats.duplicates;
  result.processed += stats.created + stats.updated + stats.duplicates;
}

/**
 * التطبيع لكل الوظائف اللي جت من المصدر. الوظيفة اللي بتفشل في التطبيع
 * بتتحسب خطأ وبتتخطى — زي ما كان بيحصل قبل كده بالحرف.
 */
function normalizeAll(rawJobs: RawJob[], result: SourceRunResult): NormalizedJob[] {
  const normalized: NormalizedJob[] = [];

  for (const raw of rawJobs) {
    try {
      normalized.push(normalizeRawJob(raw));
    } catch (error) {
      result.errors += 1;
      if (result.errors <= 3) {
        console.warn(`[ingest:${result.source}] skipped job:`, (error as Error).message);
      }
    }
  }

  return normalized;
}

async function upsertSourceRecord(source: JobSource) {
  return prisma.source.upsert({
    where: { key: source.key },
    update: { name: source.name, type: source.type },
    create: { key: source.key, name: source.name, type: source.type },
  });
}

async function markSource(
  sourceId: string,
  status: SourceRunResult['status'],
  message?: string,
): Promise<void> {
  await prisma.source.update({
    where: { id: sourceId },
    data: {
      lastRunAt: new Date(),
      lastStatus: status,
      lastError: status === 'error' ? message?.slice(0, 500) : null,
    },
  });
}

/**
 * بيسجّل إن المصدر ابتدى دلوقتي — قبل السحب مش بعده.
 *
 * ليه؟ لو العملية ماتت في النص (تايم أوت الفنكشن، إعادة تشغيل، OOM) مفيش
 * markSource بيوصل، فالصف بيفضل على آخر حالة قديمة أو NULL. ده اللي حصل مع
 * Jooble: ٣٤٢٨ وظيفة في الداتابيز و lastRunAt فاضي، يعني فشل خاص بـ Jooble
 * كان هيبان كأنه "مصدر ما اشتغلش أصلًا" بدل ما يبان كفشل.
 * الحالة 'running' بتفضل ظاهرة لحد ما markSource يكتب النتيجة الحقيقية.
 */
async function markSourceStarted(sourceId: string): Promise<void> {
  await prisma.source
    .update({
      where: { id: sourceId },
      data: { lastRunAt: new Date(), lastStatus: 'running', lastError: null },
    })
    .catch(() => {
      // التسجيل مش أهم من السحب
    });
}

/**
 * تشغيل السحب. كل تشغيل بيتسجّل في IngestRun — منه لوحة التحكم بتقرأ
 * آخر تشغيل ومدته ونتيجته، ومن غير سجل مش ممكن نقول "السحب شغال" بثقة.
 */
export async function runIngestion(options: RunOptions = {}): Promise<SourceRunResult[]> {
  const sources = options.sources ?? selectSources(options.only);
  const caches = new IngestCaches();
  const results: SourceRunResult[] = [];
  const startedAt = Date.now();

  // لو التسجيل نفسه فشل، السحب بيكمّل — السجل مش أهم من الشغل
  const run = await prisma.ingestRun
    .create({ data: { trigger: options.trigger ?? 'cron' } })
    .catch(() => null);

  try {
    for (const source of sources) {
      results.push(await runSourceFull(source, caches));
    }

    if (options.prune !== false) {
      await pruneStaleJobs();
    }
  } catch (error) {
    if (run) {
      await prisma.ingestRun
        .update({
          where: { id: run.id },
          data: {
            finishedAt: new Date(),
            durationMs: Date.now() - startedAt,
            ok: false,
            error: (error as Error).message,
          },
        })
        .catch(() => {});
    }
    throw error;
  }

  if (run) {
    const sum = (key: 'created' | 'updated' | 'duplicates' | 'errors') =>
      results.reduce((total, item) => total + item[key], 0);

    await prisma.ingestRun
      .update({
        where: { id: run.id },
        data: {
          finishedAt: new Date(),
          durationMs: Date.now() - startedAt,
          ok: results.every((item) => item.status !== 'error'),
          created: sum('created'),
          updated: sum('updated'),
          duplicates: sum('duplicates'),
          errors: sum('errors'),
          detail: JSON.stringify(
            results.map((item) => ({
              source: item.source,
              status: item.status,
              fetched: item.fetched,
              created: item.created,
              updated: item.updated,
              duplicates: item.duplicates,
              skipped: item.skipped,
              errors: item.errors,
              durationMs: item.durationMs,
              message: item.message ?? null,
            })),
          ),
        },
      })
      .catch(() => {});
  }

  return results;
}

async function runSourceFull(source: JobSource, caches: IngestCaches): Promise<SourceRunResult> {
  const startedAt = Date.now();
  const record = await upsertSourceRecord(source);
  await markSourceStarted(record.id);
  const result = emptyResult(source);

  if (!source.isConfigured()) {
    result.status = 'skipped';
    result.message = 'المفاتيح مش متظبطة';
    result.durationMs = Date.now() - startedAt;
    await markSource(record.id, 'skipped');
    console.log(`[ingest:${source.key}] skipped — مفاتيحه مش موجودة`);
    return result;
  }

  try {
    const rawJobs = await source.fetchJobs();
    result.fetched = rawJobs.length;
    console.log(`[ingest:${source.key}] fetched ${rawJobs.length} jobs`);

    const normalized = normalizeAll(rawJobs, result);
    const stats = await persistJobsBatch(
      normalized,
      { sourceId: record.id, sourceType: source.type },
      caches,
    );
    applyStats(result, stats);
    result.status = 'ok';
  } catch (error) {
    result.status = 'error';
    result.message = (error as Error).message;
    console.error(`[ingest:${source.key}] failed:`, result.message);
  }

  result.durationMs = Date.now() - startedAt;
  await markSource(record.id, result.status, result.message);

  const summary = `+${result.created} new, ~${result.updated} updated, ${result.duplicates} dup, ${result.errors} err`;
  console.log(`[ingest:${source.key}] done in ${result.durationMs}ms — ${summary}`);

  return result;
}

export interface BatchRunResult {
  status: 'ok' | 'busy' | 'empty';
  message?: string;
  results: SourceRunResult[];
  /** عدد الوظائف اللي اتعالجت في التشغيل ده */
  processed: number;
  /** خلّصنا كل المصادر في الدورة الحالية */
  cycleCompleted: boolean;
  /** المكان اللي وقفنا عنده — التشغيل اللي بعده بيكمّل منه */
  cursor: { source: number; job: number };
  durationMs: number;
}

/**
 * تشغيل محدود (اللي بيتنادى من الفنكشن المجدولة).
 *
 * بياخد قفل في الداتابيز الأول، فلو فيه سحب تاني شغال (يدوي أو مجدول) بيرجع
 * "busy" من غير ما يلمس حاجة. وبيشتغل على قد ميزانية الوقت/العدد، وبيسجّل
 * مكانه عشان التشغيل اللي بعده يكمّل من نفس النقطة.
 */
export async function runIngestionBatch(
  options: {
    only?: string[];
    maxMs?: number;
    maxJobs?: number;
    holder?: string;
    sources?: JobSource[];
  } = {},
): Promise<BatchRunResult> {
  const sources = options.sources ?? selectSources(options.only);
  const startedAt = Date.now();
  const maxMs = options.maxMs ?? env.ingest.batchMs;
  const maxJobs = options.maxJobs ?? env.ingest.batchJobs;
  const holder = options.holder ?? `batch:${process.pid}:${startedAt}`;

  if (!sources.length) {
    return {
      status: 'empty',
      message: 'مفيش مصدر متظبط',
      results: [],
      processed: 0,
      cycleCompleted: false,
      cursor: { source: 0, job: 0 },
      durationMs: 0,
    };
  }

  const leased = await acquireIngestLease(holder, env.ingest.leaseMinutes);
  if (!leased) {
    return {
      status: 'busy',
      message: 'فيه سحب تاني شغال دلوقتي — التشغيل ده اتحاوز',
      results: [],
      processed: 0,
      cycleCompleted: false,
      cursor: { source: 0, job: 0 },
      durationMs: Date.now() - startedAt,
    };
  }

  const caches = new IngestCaches();
  const results: SourceRunResult[] = [];
  const deadline = startedAt + maxMs;
  let processed = 0;

  try {
    const saved = await readIngestCursor();
    const cycleStartedAt = saved.cycleStartedAt ?? new Date();
    const startSource = saved.source % sources.length;

    let index = startSource;
    let offset = saved.job;
    let visited = 0;
    let stoppedMidSource = false;

    while (visited < sources.length && processed < maxJobs && Date.now() < deadline) {
      const source = sources[index];
      const outcome = await processSourceBatch(source, caches, {
        startOffset: offset,
        maxJobs: maxJobs - processed,
        deadline,
      });

      results.push(outcome.result);
      processed += outcome.result.processed;

      if (!outcome.complete) {
        offset = outcome.nextOffset;
        stoppedMidSource = true;
        break;
      }

      visited += 1;
      index = (index + 1) % sources.length;
      offset = 0;
    }

    const cycleCompleted = visited === sources.length;
    const cursor = cycleCompleted
      ? { source: 0, job: 0 }
      : { source: index, job: stoppedMidSource ? offset : 0 };

    await writeIngestCursor({
      source: cursor.source,
      job: cursor.job,
      cycleStartedAt: cycleCompleted ? null : cycleStartedAt,
    });

    // التنضيف مرة واحدة في آخر الدورة — مش في كل تشغيل
    if (cycleCompleted) await pruneStaleJobs();

    return {
      status: 'ok',
      results,
      processed,
      cycleCompleted,
      cursor,
      durationMs: Date.now() - startedAt,
    };
  } finally {
    await releaseIngestLease(holder);
  }
}

/**
 * مصدر واحد في تشغيل محدود: بنجيب الوظائف، بنطبّعها، وبنكتب منها قد ما الميزانية
 * تسمح. الترتيب ثابت (externalId) عشان "كمّل من مكان ما وقفت" يبقى له معنى
 * حتى لو المصدر رجّع نفس الوظائف بترتيب مختلف.
 */
async function processSourceBatch(
  source: JobSource,
  caches: IngestCaches,
  options: { startOffset: number; maxJobs: number; deadline: number },
): Promise<{ result: SourceRunResult; nextOffset: number; complete: boolean }> {
  const startedAt = Date.now();
  const record = await upsertSourceRecord(source);
  const result = emptyResult(source);

  if (!source.isConfigured()) {
    result.status = 'skipped';
    result.message = 'المفاتيح مش متظبطة';
    result.durationMs = Date.now() - startedAt;
    await markSource(record.id, 'skipped');
    console.log(`[ingest:${source.key}] skipped — مفاتيحه مش موجودة`);
    return { result, nextOffset: 0, complete: true };
  }

  await markSourceStarted(record.id);

  let rawJobs: RawJob[];
  try {
    rawJobs = await source.fetchJobs();
  } catch (error) {
    result.status = 'error';
    result.message = (error as Error).message;
    result.durationMs = Date.now() - startedAt;
    await markSource(record.id, 'error', result.message);
    console.error(`[ingest:${source.key}] failed:`, result.message);
    return { result, nextOffset: options.startOffset, complete: true };
  }

  result.fetched = rawJobs.length;
  const normalized = normalizeAll(rawJobs, result).sort((a, b) =>
    a.externalId < b.externalId ? -1 : a.externalId > b.externalId ? 1 : 0,
  );

  const start = Math.min(options.startOffset, normalized.length);
  const slice: NormalizedJob[] = [];
  for (let index = start; index < normalized.length; index += 1) {
    if (slice.length >= options.maxJobs || Date.now() > options.deadline) break;
    slice.push(normalized[index]);
  }

  try {
    const stats = await persistJobsBatch(
      slice,
      { sourceId: record.id, sourceType: source.type },
      caches,
    );
    applyStats(result, stats);
    result.status = 'ok';
  } catch (error) {
    result.status = 'error';
    result.message = (error as Error).message;
    console.error(`[ingest:${source.key}] batch failed:`, result.message);
  }

  result.durationMs = Date.now() - startedAt;
  await markSource(record.id, result.status, result.message);

  const nextOffset = start + slice.length;
  console.log(
    `[ingest:${source.key}] batch ${start}..${nextOffset}/${normalized.length} in ${result.durationMs}ms — ` +
      `+${result.created} new, ~${result.updated} updated, ${result.duplicates} dup`,
  );

  // لو الكتابة فشلت بنقف مكاننا بدل ما نعدّي وظائف من غير ما تتكتب
  const complete = result.status === 'error' ? false : nextOffset >= normalized.length;
  return { result, nextOffset: complete ? 0 : nextOffset, complete };
}

/**
 * يمسح الوظائف اللي مش ظهرت في أي مصدر من 45 يوم (مع مراعاة إن الإعلان ممكن
 * يكون اتقفل). ده تنضيف للداتابيز بس — الإخفاء من الموقع بيحصل عند
 * JOB_TTL_DAYS عن طريق activeJobWhere.
 */
export async function pruneStaleJobs(days = Math.max(45, env.jobTtlDays)): Promise<number> {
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
