import { prisma } from '../db';
import { runIngestion, runIngestionBatch, ALL_SOURCES } from '../services/ingestion';
import { jsearchRequestUrl, planJSearchRun } from '../services/ingestion/sources/jsearch-plan';

/**
 * تشغيل السحب يدويًا من التيرمنال:
 *   npm run ingest                      → كل المصادر اللي مفاتيحها موجودة
 *   npm run ingest -- --source=jooble   → مصدر واحد
 *   npm run ingest -- --batch           → دفعة محدودة (زي اللي بتشتغل مجدولة)
 *   npm run ingest -- --batch --max-jobs=200 --max-ms=15000
 *   npm run ingest -- --source=jsearch --dry-run  → يعرض استعلامات JSearch من غير ما يبعت طلبات
 */
async function main() {
  const args = process.argv.slice(2);
  const source = args.find((arg) => arg.startsWith('--source='))?.split('=')[1];
  const dryRun = args.includes('--dry-run');
  const batch = args.includes('--batch');
  const maxJobs = numberArg(args, '--max-jobs=');
  const maxMs = numberArg(args, '--max-ms=');

  if (dryRun) {
    if (source && source !== 'jsearch') {
      console.error(`--dry-run متاح لـ jsearch بس حاليًا (المصدر: ${source})`);
      process.exitCode = 1;
      return;
    }

    const plan = planJSearchRun();
    console.log(
      `[dry-run] ${plan.queries.length}/${plan.matrixSize} استعلام، ${plan.requests} طلب` +
        (plan.note ? ` — ${plan.note}` : ''),
    );
    for (const query of plan.queries) {
      console.log(`  ${query.countryLabel}/${query.roleKey} → ${query.query}`);
      for (let page = 1; page <= plan.pages; page += 1) {
        console.log(`    ${jsearchRequestUrl(query, page, plan.datePosted)}`);
      }
    }
    return;
  }

  if (source && !ALL_SOURCES.some((item) => item.key === source)) {
    console.error(`مصدر غير معروف: ${source}`);
    console.error(`المتاح: ${ALL_SOURCES.map((item) => item.key).join(', ')}`);
    process.exitCode = 1;
    return;
  }

  if (batch) {
    const result = await runIngestionBatch({
      only: source ? [source] : undefined,
      maxJobs,
      maxMs,
      holder: `cli:${process.pid}`,
    });

    if (result.status === 'busy') {
      console.error(`[batch] ${result.message}`);
      process.exitCode = 1;
      return;
    }

    console.table(result.results);
    console.log(
      `[batch] ${result.processed} وظيفة في ${result.durationMs}ms — ` +
        (result.cycleCompleted
          ? 'الدورة خلصت'
          : `وقفنا عند المصدر #${result.cursor.source}، وظيفة #${result.cursor.job}`),
    );
    return;
  }

  const results = await runIngestion({ only: source ? [source] : undefined });
  console.table(results);
}

function numberArg(args: string[], prefix: string): number | undefined {
  const raw = args.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : undefined;
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
