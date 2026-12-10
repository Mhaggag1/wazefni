import { prisma } from '../db';
import { runIngestion, ALL_SOURCES } from '../services/ingestion';

/**
 * تشغيل السحب يدويًا من التيرمنال:
 *   npm run ingest                      → كل المصادر المتاحة (demo + اللي له مفاتيح)
 *   npm run ingest -- --source=jooble   → مصدر واحد
 *   npm run ingest -- --no-demo         → من غير البيانات التجريبية
 */
async function main() {
  const args = process.argv.slice(2);
  const source = args.find((arg) => arg.startsWith('--source='))?.split('=')[1];
  const includeDemo = !args.includes('--no-demo');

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
