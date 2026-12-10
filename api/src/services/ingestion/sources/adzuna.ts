import { env } from '../../../env';
import { fetchJson } from '../../../lib/fetch';
import type { JobSource, RawJob } from '../types';

/** Adzuna API — https://developer.adzuna.com/ (مجاني) */
interface AdzunaResponse {
  results: Array<{
    id: string;
    title: string;
    description: string;
    redirect_url: string;
    created: string;
    salary_min?: number;
    salary_max?: number;
    contract_time?: string;
    company?: { display_name?: string };
    location?: { display_name?: string; area?: string[] };
    category?: { label?: string };
  }>;
}

const CURRENCY_BY_COUNTRY: Record<string, string> = {
  gb: 'GBP', us: 'USD', au: 'AUD', ca: 'CAD', de: 'EUR', fr: 'EUR', nl: 'EUR',
  it: 'EUR', es: 'EUR', at: 'EUR', be: 'EUR', ch: 'CHF', in: 'INR', sg: 'SGD',
  pl: 'PLN', br: 'BRL', mx: 'MXN', za: 'ZAR', ru: 'RUB', nz: 'NZD',
};

export const adzunaSource: JobSource = {
  key: 'adzuna',
  name: 'Adzuna',
  type: 'api',
  isConfigured: () => Boolean(env.adzuna.appId && env.adzuna.appKey),
  async fetchJobs(): Promise<RawJob[]> {
    const { appId, appKey, country, query, pages, results } = env.adzuna;
    if (!appId || !appKey) return [];

    const jobs: RawJob[] = [];
    for (let page = 1; page <= pages; page++) {
      const params = new URLSearchParams({
        app_id: appId,
        app_key: appKey,
        results_per_page: String(results),
        'content-type': 'application/json',
      });
      if (query) params.set('what', query);

      const url = `https://api.adzuna.com/v1/api/jobs/${country}/search/${page}?${params}`;
      const data = await fetchJson<AdzunaResponse>(url);
      if (!data.results?.length) break;

      for (const item of data.results) {
        jobs.push({
          externalId: item.id,
          title: item.title,
          company: item.company?.display_name ?? 'شركة غير معلنة',
          description: item.description ?? '',
          url: item.redirect_url,
          city: item.location?.display_name?.split(',')[0]?.trim() ?? null,
          country: item.location?.area?.at(-1) ?? null,
          salaryMin: item.salary_min ? Math.round(item.salary_min) : null,
          salaryMax: item.salary_max ? Math.round(item.salary_max) : null,
          currency: CURRENCY_BY_COUNTRY[country] ?? null,
          salaryPeriod: 'year',
          employmentType: item.contract_time?.replace('_', '-') ?? null,
          postedAt: item.created ? new Date(item.created) : null,
        });
      }
    }

    return jobs;
  },
};
