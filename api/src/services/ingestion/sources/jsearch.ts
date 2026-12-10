import { env } from '../../../env';
import { fetchJson } from '../../../lib/fetch';
import type { JobSource, RawJob } from '../types';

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

export const jsearchSource: JobSource = {
  key: 'jsearch',
  name: 'JSearch',
  type: 'api',
  isConfigured: () => Boolean(env.jsearch.rapidApiKey),
  async fetchJobs(): Promise<RawJob[]> {
    const { rapidApiKey, host, query, country, pages } = env.jsearch;
    if (!rapidApiKey) return [];

    const jobs: RawJob[] = [];
    for (let page = 1; page <= pages; page++) {
      const params = new URLSearchParams({
        query,
        page: String(page),
        num_pages: '1',
        country,
        date_posted: 'month',
      });

      const data = await fetchJson<JSearchResponse>(
        `https://${host}/search?${params}`,
        {
          headers: {
            'X-RapidAPI-Key': rapidApiKey,
            'X-RapidAPI-Host': host,
          },
        },
      );

      if (!data.data?.length) break;

      for (const item of data.data) {
        jobs.push({
          externalId: item.job_id,
          title: item.job_title,
          company: item.employer_name || 'شركة غير معلنة',
          description: item.job_description ?? '',
          url: item.job_apply_link ?? item.job_google_link ?? '',
          city: item.job_city ?? null,
          country: item.job_country ?? null,
          isRemote: item.job_is_remote ?? null,
          employmentType: item.job_employment_type?.toLowerCase() ?? null,
          salaryMin: item.job_min_salary ?? null,
          salaryMax: item.job_max_salary ?? null,
          currency: item.job_salary_currency ?? null,
          salaryPeriod: item.job_salary_period?.toLowerCase() === 'year' ? 'year' : 'month',
          postedAt: item.job_posted_at_timestamp
            ? new Date(item.job_posted_at_timestamp * 1000)
            : null,
        });
      }
    }

    return jobs;
  },
};
