import { env } from '../../../env';
import { fetchJson } from '../../../lib/fetch';
import type { JobSource, RawJob } from '../types';
import { jsearchRequestUrl, planJSearchRun, recordJSearchUsage } from './jsearch-plan';

/** JSearch (RapidAPI) — https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch */
interface JSearchResponse {
  data: Array<{
    job_id: string;
    job_title: string;
    employer_name: string;
    employer_logo?: string | null;
    job_city?: string | null;
    job_country?: string | null;
    job_employment_type?: string | null;
    job_min_salary?: number | null;
    job_max_salary?: number | null;
    job_salary_currency?: string | null;
    job_salary_period?: string | null;
    job_description?: string | null;
    job_apply_link?: string | null;
    job_google_link?: string | null;
    job_posted_at_timestamp?: number | null;
    job_is_remote?: boolean | null;
  }>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * JSearch بيرجّع أنواع الدوام بأسماء زي FULLTIME / PARTTIME،
 * والتطبيق كله شغال بـ full-time / part-time / contract / internship.
 * من غير التحويل ده الفلاتر على /jobs مش بتلاقي وظايف JSearch.
 */
const EMPLOYMENT_TYPES: Record<string, string> = {
  FULLTIME: 'full-time',
  'FULL-TIME': 'full-time',
  'FULL_TIME': 'full-time',
  PARTTIME: 'part-time',
  'PART-TIME': 'part-time',
  'PART_TIME': 'part-time',
  CONTRACTOR: 'contract',
  CONTRACT: 'contract',
  INTERN: 'internship',
  INTERNSHIP: 'internship',
  FREELANCE: 'freelance',
  OTHER: '',
};

function employmentType(value: string | null | undefined): string | null {
  if (!value) return null;
  const normalized = EMPLOYMENT_TYPES[value.trim().toUpperCase()];
  return normalized === undefined ? value.trim().toLowerCase() : normalized || null;
}

/** 429 = تعدّينا الحد، 403 = مفتاح/باقة مش مسموح — الحالتين معناها "اقف" */
function isStopError(message: string): boolean {
  return /\bHTTP (429|403)\b/.test(message);
}

export const jsearchSource: JobSource = {
  key: 'jsearch',
  name: 'JSearch',
  type: 'api',
  isConfigured: () => Boolean(env.jsearch.rapidApiKey),

  async fetchJobs(): Promise<RawJob[]> {
    const { rapidApiKey, host } = env.jsearch;
    if (!rapidApiKey) return [];

    // متغيرات قديمة من النسخة اللي كان فيها استعلام واحد — بننبّه بدل ما نتجاهلها بصمت
    if (process.env.JSEARCH_QUERY || process.env.JSEARCH_COUNTRY) {
      console.warn(
        '[ingest:jsearch] JSEARCH_QUERY وJSEARCH_COUNTRY اتلغوا — المصفوفة بقت في config/jsearch.json ' +
          '(أو JSEARCH_ROLES / JSEARCH_COUNTRIES)',
      );
    }

    // المصفوفة (دور × دولة) + شريحة التشغيل حسب الكوتة
    const plan = planJSearchRun();

    if (!plan.queries.length) {
      console.warn(`[ingest:jsearch] مفيش استعلامات هتتنفذ — ${plan.note}`);
      return [];
    }

    console.log(
      `[ingest:jsearch] ${plan.queries.length}/${plan.matrixSize} استعلام، ` +
        `${plan.requests} طلب، فاصل ${plan.intervalMs}ms` +
        (plan.note ? ` — ${plan.note}` : ''),
    );

    const jobs: RawJob[] = [];
    const seen = new Set<string>();
    let requests = 0;
    let queriesUsed = 0;
    let stopReason: string | null = null;

    for (const target of plan.queries) {
      queriesUsed += 1;

      for (let page = 1; page <= plan.pages; page += 1) {
        // فاصل بين الطلبات عشان مانضربش rate limit
        if (requests > 0) await sleep(plan.intervalMs);

        const url = jsearchRequestUrl(target, page, plan.datePosted);

        try {
          const data = await fetchJson<JSearchResponse>(url, {
            headers: {
              'X-RapidAPI-Key': rapidApiKey,
              'X-RapidAPI-Host': host,
            },
          });
          requests += 1;

          if (!data.data?.length) break;

          for (const item of data.data) {
            if (!item.job_id || seen.has(item.job_id)) continue;
            seen.add(item.job_id);

            jobs.push({
              externalId: item.job_id,
              title: item.job_title,
              company: item.employer_name || 'شركة غير معلنة',
              description: item.job_description ?? '',
              url: item.job_apply_link ?? item.job_google_link ?? '',
              city: item.job_city ?? null,
              // لو JSearch مارجّعش الدولة، بناخد دولة الاستعلام نفسه
              country: item.job_country ?? target.countryName,
              isRemote: item.job_is_remote ?? null,
              employmentType: employmentType(item.job_employment_type),
              salaryMin: item.job_min_salary ?? null,
              salaryMax: item.job_max_salary ?? null,
              currency: item.job_salary_currency ?? null,
              salaryPeriod: item.job_salary_period?.toLowerCase() === 'year' ? 'year' : 'month',
              postedAt: item.job_posted_at_timestamp
                ? new Date(item.job_posted_at_timestamp * 1000)
                : null,
            });
          }
        } catch (error) {
          requests += 1;
          const message = (error as Error).message;

          if (isStopError(message)) {
            stopReason = message;
            console.warn(
              `[ingest:jsearch] ${target.countryLabel}/${target.roleKey} — وقفت السحب: ${message}`,
            );
            break;
          }

          // فشل استعلام واحد ميقفش الباقي
          console.warn(
            `[ingest:jsearch] ${target.countryLabel}/${target.roleKey} page ${page} failed: ${message}`,
          );
          break;
        }
      }

      if (stopReason) break;
    }

    // بنسجّل اللي اتصرف حتى لو وقفنا في النص
    recordJSearchUsage(requests, queriesUsed);

    console.log(
      `[ingest:jsearch] ${queriesUsed}/${plan.queries.length} استعلام، ${requests} طلب، ` +
        `${jobs.length} وظيفة فريدة` +
        (stopReason ? ` — متوقف: ${stopReason.slice(0, 80)}` : ''),
    );

    // لو مفيش أي وظيفة ووقفنا بسبب الكوتة/المفتاح، نرمي خطأ عشان يبان في Source.lastError
    if (!jobs.length && stopReason) {
      throw new Error(`JSearch: ${stopReason}`);
    }

    return jobs;
  },
};
