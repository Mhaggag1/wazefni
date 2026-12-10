import { prisma } from '../src/db';
import { runIngestion, seedSkills } from '../src/services/ingestion';
import { CATEGORIES } from '../src/services/ingestion/taxonomy';
import { ARTICLES } from './articles';

/** Seed آمن للتشغيل المتكرر (idempotent) */
async function main() {
  console.log('— seeding categories');

  for (const [index, category] of CATEGORIES.entries()) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: { name: category.name, icon: category.icon, order: index },
      create: {
        slug: category.slug,
        name: category.name,
        icon: category.icon,
        order: index,
      },
    });
  }

  console.log('— seeding skills');
  const skillsCreated = await seedSkills();
  console.log(`  ${skillsCreated} new skills`);

  console.log('— seeding articles');
  for (const [index, article] of ARTICLES.entries()) {
    await prisma.article.upsert({
      where: { slug: article.slug },
      update: {
        title: article.title,
        excerpt: article.excerpt,
        body: article.body,
        category: article.category,
      },
      create: {
        ...article,
        // تواريخ متفرقة على آخر أسابيع عشان القائمة تبان طبيعية (بتتحدد مرة واحدة فقط)
        publishedAt: new Date(Date.now() - index * 4 * 86_400_000),
      },
    });
  }

  console.log('— ingesting demo jobs');
  const results = await runIngestion({ only: ['demo'], prune: false });
  console.table(results);

  const counts = await Promise.all([
    prisma.job.count(),
    prisma.company.count(),
    prisma.skill.count(),
    prisma.article.count(),
  ]);

  console.log(
    `✔ done — ${counts[0]} jobs, ${counts[1]} companies, ${counts[2]} skills, ${counts[3]} articles`,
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
