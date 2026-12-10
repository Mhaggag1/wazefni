import { fetchJson } from '../../../lib/fetch';
import type { JobSource, RawJob } from '../types';

/**
 * Remote OK — https://remoteok.com/api
 *
 * شروطهم (نص الـ API نفسه): لازم لينك راجع لصفحة الوظيفة على Remote OK
 * مع ذكرهم كمصدر، وإلا بيوقفوا الوصول. عشان كده sourceUrl بيشاور على صفحتهم
 * والاسم بيظهر في "المصدر" على الكارت. مفيش scraping: ده API عام للاستخدام.
 */
interface RemoteOkJob {
  id?: string | number;
  slug?: string;
  company?: string;
  position?: string;
  description?: string;
  location?: string;
  tags?: string[];
  url?: string;
  apply_url?: string;
  date?: string;
  salary_min?: number;
  salary_max?: number;
  legal?: string;
}

/** مكان الريموت في Remote OK نص حر: "Worldwide" / "US Only" / "Europe" … */
function regionFromLocation(location: string): string | null {
  const value = location.toLowerCase();
  if (!value) return null;
  if (/(worldwide|anywhere|global)/.test(value)) return 'worldwide';
  if (/(america|united states|\bus\b|canada|latam|brazil|mexico)/.test(value)) return 'americas';
  if (/(europe|emea|\buk\b|germany|france|spain|poland|portugal)/.test(value)) return 'emea';
  if (/(asia|apac|india|japan|singapore|australia|philippines)/.test(value)) return 'apac';
  if (/(mena|middle east|gulf|egypt|saudi|emirates|uae|qatar|kuwait|bahrain|oman|jordan)/.test(value)) {
    return 'mena';
  }
  return null;
}

export const remoteOkSource: JobSource = {
  key: 'remoteok',
  name: 'Remote OK',
  type: 'api',

  isConfigured() {
    // API عام مفتوح — مفيش مفتاح
    return true;
  },

  async fetchJobs(): Promise<RawJob[]> {
    const data = await fetchJson<RemoteOkJob[]>('https://remoteok.com/api');

    const jobs: RawJob[] = [];
    const seen = new Set<string>();

    for (const item of data) {
      // أول عنصر في الرد هو إشعار الشروط مش وظيفة
      if (!item.position || !item.company || !item.url) continue;
      const externalId = String(item.id ?? item.slug ?? item.url);
      if (seen.has(externalId)) continue;
      seen.add(externalId);

      const location = (item.location ?? '').trim();
      const salaryMin = item.salary_min && item.salary_min > 0 ? item.salary_min : null;
      const salaryMax = item.salary_max && item.salary_max > 0 ? item.salary_max : null;

      jobs.push({
        externalId,
        title: item.position,
        company: item.company,
        description: item.description ?? '',
        descriptionHtml: item.description ?? null,
        url: item.url,
        city: null,
        country: null,
        isRemote: true,
        remoteRegion: regionFromLocation(location),
        // المرتب في Remote OK سنوي بالدولار
        salaryMin,
        salaryMax,
        currency: salaryMin || salaryMax ? 'USD' : null,
        salaryPeriod: salaryMin || salaryMax ? 'year' : null,
        postedAt: item.date ? new Date(item.date) : null,
      });
    }

    return jobs;
  },
};
