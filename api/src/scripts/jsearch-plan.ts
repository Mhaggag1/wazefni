import { prisma } from '../db';
import { env } from '../env';
import {
  buildJSearchMatrix,
  jsearchRequestUrl,
  planJSearchRun,
  readJSearchConfig,
} from '../services/ingestion/sources/jsearch-plan';

/**
 * dry run لمصفوفة JSearch — بيوريك بالظبط الاستعلامات اللي هتتبعت
 * من غير ما يستهلك أي طلب من الكوتة.
 *
 *   npm run jsearch:plan            → شريحة التشغيل الجاي (اللي هتتنفذ فعلًا)
 *   npm run jsearch:plan -- --all   → المصفوفة كاملة
 *   npm run jsearch:plan -- --json  → نفس البيانات JSON
 */
async function main() {
  const args = process.argv.slice(2);
  const all = args.includes('--all');
  const asJson = args.includes('--json');

  const config = readJSearchConfig();
  const matrix = buildJSearchMatrix();
  const plan = planJSearchRun();
  const queries = all ? matrix : plan.queries;

  if (asJson) {
    console.log(
      JSON.stringify(
        {
          configPath: plan.configPath,
          statePath: plan.statePath,
          keyConfigured: Boolean(env.jsearch.rapidApiKey),
          roles: config.roles,
          countries: config.countries,
          matrixSize: matrix.length,
          pages: plan.pages,
          datePosted: plan.datePosted,
          intervalMs: plan.intervalMs,
          limits: plan.limits,
          usage: plan.usage,
          note: plan.note,
          plannedRequests: plan.requests,
          queries: queries.map((query) => ({
            role: query.roleKey,
            country: query.countryCode,
            text: query.query,
            urls: Array.from({ length: plan.pages }, (_, index) =>
              jsearchRequestUrl(query, index + 1, plan.datePosted),
            ),
          })),
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log(`[plan] المصفوفة: ${plan.configPath}`);
  console.log(
    `[plan] ${config.roles.length} دور × ${config.countries.length} دولة = ${matrix.length} استعلام`,
  );
  console.log(
    `[plan] الأدوار: ${config.roles.map((role) => role.query).join(' | ')}`,
  );
  console.log(
    `[plan] الدول: ${config.countries.map((country) => `${country.code}:${country.name}`).join(' | ')}`,
  );
  console.log(
    `[plan] المفتاح: ${env.jsearch.rapidApiKey ? 'موجود' : 'مش موجود (الخطة بتتحسب عادي)'} | ` +
      `صفحات لكل استعلام: ${plan.pages} | date_posted: ${plan.datePosted}`,
  );
  console.log(
    `[plan] الكوتة: النهاردة ${plan.usage.dayCount}/${plan.limits.daily}، ` +
      `الشهر ${plan.usage.monthCount}/${plan.limits.monthly}، ` +
      `حد التشغيل ${plan.limits.perRun} طلب، فاصل ${plan.intervalMs}ms`,
  );

  if (!queries.length) {
    console.log(`[plan] مفيش استعلامات هتتنفذ — ${plan.note}`);
    return;
  }

  console.log(
    `\n[plan] ${all ? 'المصفوفة كاملة' : 'شريحة التشغيل الجاي'}: ${queries.length} استعلام، ` +
      `${queries.length * plan.pages} طلب` + (plan.note ? ` (${plan.note})` : ''),
  );

  for (const query of queries) {
    console.log(`\n  • ${query.countryLabel} / ${query.roleKey} → "${query.query}"`);
    for (let page = 1; page <= plan.pages; page += 1) {
      console.log(`    page ${page}: ${jsearchRequestUrl(query, page, plan.datePosted)}`);
    }
  }

  const covered = new Set(queries.map((query) => query.countryCode));
  console.log(
    `\n[plan] الدول المغطاة في الشريحة دي: ${[...covered].join(', ')} ` +
      `(${covered.size}/${config.countries.length})`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
