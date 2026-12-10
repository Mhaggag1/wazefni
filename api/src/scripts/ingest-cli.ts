import { prisma } from '../db';
import { runIngestion, ALL_SOURCES } from '../services/ingestion';
import { jsearchRequestUrl, planJSearchRun } from '../services/ingestion/sources/jsearch-plan';

/**
 * تشغيل السحب يدويًا من التيرمنال:
 *   npm run ingest                      → كل المصادر المتاحة (demo + اللي له مفاتيح)
 *   npm run ingest -- --source=jooble   → مصدر واحد
 *   npm run ingest -- --no-demo         → من غير البيانات التجريبية
 *   npm run ingest -- --source=jsearch --dry-run  → يعرض استعلامات JSearch من غير ما يبعت طلبات
 */
async function main() {
  const args = process.argv.slice(2);
  const source = args.find((arg) => arg.startsWith('--source='))?.split('=')[1];
  const includeDemo = !args.includes('--no-demo');
  const dryRun = args.includes('--dry-run');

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

  const results = await runIngestion({ only: source ? [source] : undefined, includeDemo });
  console.table(results);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
