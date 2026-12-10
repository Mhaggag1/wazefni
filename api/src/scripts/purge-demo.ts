import { prisma } from '../db';

/**
 * مسح أي بيانات تجريبية (demo) من قاعدة البيانات المحلية.
 *
 *   npm --prefix api run purge:demo
 *
 * بيمسح: وظائف مصدر demo + المصدر نفسه + الشركات اللي اتعملت من الوظائف دي وبقيت فاضية.
 * آمن للتشغيل أكتر من مرة، ومش بيلمس أي وظيفة جاية من مصدر حقيقي.
 */
async function main() {
  const sources = await prisma.source.findMany({
    where: { OR: [{ type: 'demo' }, { key: 'demo' }] },
    select: { id: true, key: true },
  });

  if (!sources.length) {
    console.log('مفيش مصدر demo في الداتابيز — مفيش حاجة تتمسح.');
    return;
  }

  const sourceIds = sources.map((source) => source.id);
  const demoJobs = await prisma.job.findMany({
    where: { sourceId: { in: sourceIds } },
    select: { id: true, companyId: true },
  });
  const companyIds = [...new Set(demoJobs.map((job) => job.companyId))];

  const deletedJobs = await prisma.job.deleteMany({ where: { sourceId: { in: sourceIds } } });
  const deletedSources = await prisma.source.deleteMany({ where: { id: { in: sourceIds } } });

  // الشركات اللي كانت بتاعة الوظائف دي بس — لو بقى ليها وظائف حقيقية بنسيبها
  const orphanCompanies = await prisma.company.findMany({
    where: { id: { in: companyIds }, jobs: { none: {} } },
    select: { id: true },
  });
  const deletedCompanies = await prisma.company.deleteMany({
    where: { id: { in: orphanCompanies.map((company) => company.id) } },
  });

  console.log(
    `✔ اتمسح ${deletedJobs.count} وظيفة تجريبية، ${deletedSources.count} مصدر، ${deletedCompanies.count} شركة فاضية`,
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
