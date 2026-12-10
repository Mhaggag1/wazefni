export interface ScoreInput {
  title: string;
  description: string;
  city: string | null;
  isRemote: boolean;
  employmentType: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  skillsCount: number;
  postedAt: Date | null;
  sourceType: string;
}

const SOURCE_TRUST: Record<string, number> = {
  api: 0.8,
  feed: 0.7,
  scrape: 0.5,
  demo: 0.3,
};

/**
 * ترتيب الوظائف = مش "الأحدث بس".
 * freshness 40% | مرتب معلن 25% | اكتمال البيانات 20% | ثقة المصدر 15%
 * النتيجة 0..100 — بتُخزَّن في Job.score وبتُستخدم في الفرز "الأنسب".
 */
export function computeJobScore(input: ScoreInput, now = Date.now()): number {
  const posted = input.postedAt?.getTime() ?? now;
  const ageHours = Math.max(0, (now - posted) / 3_600_000);
  // يتلاشى على 7 أيام: جديد = 1، أسبوع = ~0.37
  const freshness = Math.exp(-ageHours / 168);

  const hasSalary = input.salaryMin !== null || input.salaryMax !== null;
  const salary = hasSalary ? 1 : 0;

  const completeness =
    (input.description.length >= 300 ? 0.4 : input.description.length >= 120 ? 0.25 : 0.1) +
    (input.city ? 0.2 : input.isRemote ? 0.2 : 0) +
    (input.employmentType ? 0.15 : 0) +
    Math.min(0.25, input.skillsCount * 0.05);

  const trust = SOURCE_TRUST[input.sourceType] ?? 0.5;

  const raw =
    freshness * 0.4 + salary * 0.25 + Math.min(1, completeness) * 0.2 + trust * 0.15;

  return Math.round(raw * 10_000) / 100;
}
