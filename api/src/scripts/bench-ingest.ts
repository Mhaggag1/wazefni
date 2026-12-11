import { readFileSync, writeFileSync } from 'node:fs';
import { prisma } from '../db';
import { ALL_SOURCES, runIngestion } from '../services/ingestion';
import type { JobSource, RawJob, SourceType } from '../services/ingestion/types';

/**
 * أداة قياس سرعة الكتابة وكشف التكرار.
 *
 * الفكرة: بنجيب الوظائف من المصادر الحقيقية مرة واحدة وبنحفظها في ملف (fixture)،
 * وبعد كده بنعيد تشغيل نفس الداتا على أي نسخة من الكود بنفس الداتابيز — فالفرق
 * في الزمن والاستعلامات بيبقى من الكود بس، مش من الشبكة ولا من تغيّر الداتا.
 *
 * الاستخدام:
 *   # ١) تسجيل داتا حقيقية من المصادر (مرة واحدة)
 *   npx tsx src/scripts/bench-ingest.ts --capture=greenhouse,lever,remoteok --out=/tmp/fixture.json
 *
 *   # ٢) قياس تشغيل كامل على داتابيز فاضية
 *   npx tsx src/scripts/bench-ingest.ts --fixture=/tmp/fixture.json --reset --label=after
 *
 *   # ٣) قياس تاني على نفس الداتا من غير تصفير (كل الوظائف بقت موجودة = تحديثات)
 *   npx tsx src/scripts/bench-ingest.ts --fixture=/tmp/fixture.json --label=after-rerun
 *
 * الناتج JSON سطر واحد: عدد الوظائف، الجديد/المحدّث/التكرار، الزمن الكلي،
 * عدد استعلامات Prisma وزمنها.
 */

interface Fixture {
  key: string;
  name: string;
  type: SourceType;
  jobs: RawJob[];
}

interface BenchReport {
  label: string;
  fixtureJobs: number;
  sources: Array<{
    source: string;
    fetched: number;
    processed: number;
    created: number;
    updated: number;
    duplicates: number;
    errors: number;
    durationMs: number;
  }>;
  created: number;
  updated: number;
  duplicates: number;
  errors: number;
  wallMs: number;
  msPerJob: number;
  /** عدد جمل SQL اللي الداتابيز نفّذتها (من pg_stat_statements) — null على SQLite */
  dbStatements: number | null;
  statementsPerJob: number | null;
  /** إجمالي زمن التنفيذ جوه الداتابيز بالملي ثانية */
  dbMs: number | null;
}

function arg(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

function revive(jobs: RawJob[]): RawJob[] {
  return jobs.map((job) => ({
    ...job,
    postedAt: job.postedAt ? new Date(job.postedAt) : null,
  }));
}

async function capture(keys: string[], out: string): Promise<void> {
  const sources = ALL_SOURCES.filter((source) => keys.includes(source.key));
  if (!sources.length) throw new Error(`مصدر غير معروف. المتاح: ${ALL_SOURCES.map((s) => s.key).join(', ')}`);

  const fixtures: Fixture[] = [];
  for (const source of sources) {
    const jobs = await source.fetchJobs();
    fixtures.push({ key: source.key, name: source.name, type: source.type, jobs });
    console.error(`[capture] ${source.key}: ${jobs.length} وظيفة`);
  }

  writeFileSync(out, JSON.stringify(fixtures));
  console.error(`[capture] اتحفظ في ${out}`);
}

/** تصفير الداتا (بترتيب المفاتيح الأجنبية) — للقياس على داتابيز مخصصة للاختبار بس */
async function reset(): Promise<void> {
  await prisma.jobSkill.deleteMany();
  await prisma.job.deleteMany();
  await prisma.skill.deleteMany();
  await prisma.company.deleteMany();
  await prisma.category.deleteMany();
  await prisma.source.deleteMany();
  // الجدولين دول مش موجودين في النسخ القديمة من الـ schema
  await prisma.ingestLease.deleteMany().catch(() => {});
  await prisma.ingestState.deleteMany().catch(() => {});
  console.error('[reset] الداتا اتصفّرت');
}

/**
 * إحصائيات الداتابيز نفسها (Postgres): عدد الجمل اللي اتنفّذت وزمنها.
 * ده أدق من عدّاد في الكود لأنه بيقيس اللي وصل للداتابيز فعلًا.
 */
async function dbStats(): Promise<{ statements: number; ms: number } | null> {
  try {
    const rows = await prisma.$queryRaw<Array<{ statements: number; ms: number }>>`
      select coalesce(sum(calls), 0)::int as statements,
             coalesce(sum(total_exec_time), 0)::float8 as ms
      from pg_stat_statements
      where dbid = (select oid from pg_database where datname = current_database())
    `;
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

async function bench(file: string, options: { label: string; reset: boolean }): Promise<void> {
  const fixtures: Fixture[] = JSON.parse(readFileSync(file, 'utf8'));
  if (options.reset) await reset();

  const before = await dbStats();

  const sources: JobSource[] = fixtures.map((fixture) => ({
    key: fixture.key,
    name: fixture.name,
    type: fixture.type,
    isConfigured: () => true,
    fetchJobs: async () => revive(fixture.jobs),
  }));

  const startedAt = Date.now();
  const results = await runIngestion({ sources, prune: false });
  const wallMs = Date.now() - startedAt;
  const after = await dbStats();

  const report: BenchReport = {
    label: options.label,
    fixtureJobs: fixtures.reduce((sum, fixture) => sum + fixture.jobs.length, 0),
    sources: results.map((result) => ({
      source: result.source,
      fetched: result.fetched,
      // النسخ الأقدم من الكود مش عندها حقل processed — بنحسبه من النتيجة
      processed:
        (result as { processed?: number }).processed ??
        result.created + result.updated + result.duplicates,
      created: result.created,
      updated: result.updated,
      duplicates: result.duplicates,
      errors: result.errors,
      durationMs: result.durationMs,
    })),
    created: results.reduce((sum, result) => sum + result.created, 0),
    updated: results.reduce((sum, result) => sum + result.updated, 0),
    duplicates: results.reduce((sum, result) => sum + result.duplicates, 0),
    errors: results.reduce((sum, result) => sum + result.errors, 0),
    wallMs,
    msPerJob: 0,
    dbStatements: before && after ? after.statements - before.statements : null,
    statementsPerJob: null,
    dbMs: before && after ? Math.round(after.ms - before.ms) : null,
  };

  const written = report.created + report.updated + report.duplicates;
  report.msPerJob = written ? Number((wallMs / written).toFixed(1)) : 0;
  report.statementsPerJob =
    written && report.dbStatements !== null
      ? Number((report.dbStatements / written).toFixed(2))
      : null;

  console.log(JSON.stringify(report));
}

async function main(): Promise<void> {
  const captureKeys = arg('capture');
  const out = arg('out');
  const fixture = arg('fixture');
  const label = arg('label') ?? 'run';
  const doReset = process.argv.includes('--reset');

  if (captureKeys) {
    if (!out) throw new Error('--out مطلوب مع --capture');
    await capture(captureKeys.split(',').map((key) => key.trim()), out);
    return;
  }

  if (!fixture) {
    throw new Error('استخدم --capture=... --out=... أو --fixture=...');
  }

  await bench(fixture, { label, reset: doReset });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
