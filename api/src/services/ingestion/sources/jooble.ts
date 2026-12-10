import { env } from '../../../env';
import { fetchJson } from '../../../lib/fetch';
import type { JobSource, RawJob } from '../types';

/** Jooble API — https://jooble.org/api/about (مفتاح مجاني، يغطي مصر والخليج) */
interface JoobleResponse {
  totalCount: number;
  jobs: Array<{
    id: string | number;
    title: string;
    location: string;
    description: string;
    snippet?: string;
    salary?: string;
    source?: string;
    type?: string;
    link: string;
    company: string;
    updated: string;
  }>;
}

/**
 * مفاتيح Jooble مربوطة بالدومين اللي اتعمل منه الطلب.
 * مفتاح jooble.org العالمي مبيشتغلش على المواقع الإقليمية (بيرجع 403).
 */
const REGIONAL_SITES = {
  eg: { host: 'https://eg.jooble.org', location: 'Egypt', label: 'مصر' },
  sa: { host: 'https://sa.jooble.org', location: 'Saudi Arabia', label: 'السعودية' },
  ae: { host: 'https://ae.jooble.org', location: 'United Arab Emirates', label: 'الإمارات' },
  kw: { host: 'https://kw.jooble.org', location: 'Kuwait', label: 'الكويت' },
  qa: { host: 'https://qa.jooble.org', location: 'Qatar', label: 'قطر' },
  bh: { host: 'https://bh.jooble.org', location: 'Bahrain', label: 'البحرين' },
} as const;

type RegionCode = keyof typeof REGIONAL_SITES;

interface JoobleTarget {
  host: string;
  key: string;
  location: string;
  label: string;
}

function buildTargets(): JoobleTarget[] {
  const { apiKey, locations, regions } = env.jooble;
  const targets: JoobleTarget[] = [];

  // المفتاح العالمي: بنلف على كل دولة مطلوبة
  if (apiKey) {
    for (const location of locations) {
      targets.push({ host: 'https://jooble.org', key: apiKey, location, label: location });
    }
  }

  // المفاتيح الإقليمية: كل واحد على دومينه
  for (const [code, site] of Object.entries(REGIONAL_SITES) as Array<
    [RegionCode, (typeof REGIONAL_SITES)[RegionCode]]
  >) {
    const key = regions[code];
    if (key) {
      targets.push({ host: site.host, key, location: site.location, label: site.label });
    }
  }

  return targets;
}

function fetchPage(target: JoobleTarget, keywords: string, page: number) {
  return fetchJson<JoobleResponse>(`${target.host}/api/${target.key}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keywords, location: target.location, page: String(page) }),
  });
}

export const joobleSource: JobSource = {
  key: 'jooble',
  name: 'Jooble',
  type: 'api',
  isConfigured: () =>
    Boolean(env.jooble.apiKey) || Object.values(env.jooble.regions).some(Boolean),
  async fetchJobs(): Promise<RawJob[]> {
    const { keywords, pages, delayMs } = env.jooble;
    const targets = buildTargets();
    if (!targets.length) return [];

    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const jobs: RawJob[] = [];
    const seen = new Set<string>();

    for (const target of targets) {
      // سقف الصفحات = JOOBLE_PAGES أو اللي متاح فعلًا للدولة، أيهما أقل
      let maxPages = pages;

      for (let page = 1; page <= maxPages; page++) {
        let data: JoobleResponse;

        try {
          data = await fetchPage(target, keywords, page);
        } catch (error) {
          // محاولة تانية بعد انتظار لو Jooble ضغط علينا (429/5xx)
          const message = (error as Error).message;
          const retryable = /HTTP (429|5\d\d)/.test(message);
          if (retryable) {
            await sleep(delayMs + 2000);
            try {
              data = await fetchPage(target, keywords, page);
            } catch (retryError) {
              console.warn(
                `[ingest:jooble] ${target.label} page ${page} failed after retry:`,
                (retryError as Error).message,
              );
              break;
            }
          } else {
            // فشل دولة واحدة ميقفش باقي الدول
            console.warn(
              `[ingest:jooble] ${target.label} page ${page} failed:`,
              message,
            );
            break;
          }
        }

        if (page === 1 && data.totalCount) {
          const available = Math.ceil(data.totalCount / 30);
          maxPages = Math.min(pages, available);
        }

        if (delayMs) await sleep(delayMs);

        if (!data.jobs?.length) break;

        for (const item of data.jobs) {
          const externalId = String(item.id ?? item.link);
          if (seen.has(externalId)) continue;
          seen.add(externalId);

          // location غالبًا "Cairo, Egypt" — لو اسم الدولة بس، المدينة تبقى غير محددة
          const parts = (item.location ?? '')
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean);
          const onlyCountry =
            parts.length === 1 && parts[0].toLowerCase() === target.location.toLowerCase();

          jobs.push({
            externalId,
            title: item.title,
            company: item.company || 'شركة غير معلنة',
            description: item.description || item.snippet || '',
            url: item.link,
            city: parts.length && !onlyCountry ? parts[0] : null,
            country: parts.length >= 2 ? parts[parts.length - 1] : target.location,
            employmentType: item.type || null,
            salaryRaw: item.salary || null,
            postedAt: item.updated ? new Date(item.updated) : null,
          });
        }
      }
    }

    return jobs;
  },
};
