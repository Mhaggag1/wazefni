import type { Prisma } from '@prisma/client';
import { env } from '../env';

/**
 * متى الإعلان يبقى "متاح"؟
 *
 * القاعدة: الإعلان بيتشال من الموقع لو عدّت عليه مدة JOB_TTL_DAYS من آخر مرة
 * شوفناه فيها في المصدر (lastSeenAt) — مش من تاريخ النشر. إعلان اتقفل في
 * المصدر بيقف يظهر لنا، فآخر ظهور هو أقرب دليل عندنا إنه لسه موجود.
 *
 * نفس القاعدة بالحرف موجودة في الواجهة (web/src/app/core/job-jsonld.ts) اللي
 * بتحسب بيها validThrough في JobPosting — لو اتغيّرت هنا لازم تتغيّر هناك،
 * عشان الصفحة والـ schema يقولوا نفس الكلام.
 */
export function jobTtlCutoff(now = new Date()): Date {
  return new Date(now.getTime() - env.jobTtlDays * 86_400_000);
}

/**
 * شرط Prisma للوظائف المتاحة: إما عندها expiresAt في المستقبل (لو المصدر
 * قال تاريخ انتهاء)، أو مالهاش expiresAt وآخر ظهور جوه المدة.
 */
export function activeJobWhere(now = new Date()): Prisma.JobWhereInput {
  return {
    OR: [
      { expiresAt: { gt: now } },
      { expiresAt: null, lastSeenAt: { gte: jobTtlCutoff(now) } },
    ],
  };
}

/** نفس الشرط لكن بيتحط جوه شرط تاني (مدينة/شركة/تصنيف) */
export function withActiveJobs(
  where: Prisma.JobWhereInput,
  now = new Date(),
): Prisma.JobWhereInput {
  return { AND: [where, activeJobWhere(now)] };
}

/** نفس القاعدة لكن لصف واحد مقروء بالفعل (صفحة الوظيفة مثلًا) */
export function isJobActive(
  job: { expiresAt: Date | null; lastSeenAt: Date },
  now = new Date(),
): boolean {
  if (job.expiresAt) return job.expiresAt.getTime() > now.getTime();
  return job.lastSeenAt.getTime() >= jobTtlCutoff(now).getTime();
}
