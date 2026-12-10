import { fetchJson } from '../../../lib/fetch';
import type { JobSource, RawJob } from '../types';

/**
 * Careerjet — واجهة affiliate رسمية (https://www.careerjet.com/partners/)
 *
 * دي الطريقة المسموحة الوحيدة لسحب وظائف Careerjet: لازم affiliate ID
 * بيتوافق عليه من عندهم. مفيش scraping للصفحات (robots.txt بيمنع /job/ و/jobview/).
 *
 * المصدر ده مقفول لحد ما يتحط CAREERJET_AFFID في .env، وبعدها بيشتغل لوحده.
 * ملاحظة: مش متجرّب على داتا حقيقية لسه لأن الـ affiliate ID مش موجود.
 */
interface CareerjetJob {
  title?: string;
  company?: string;
  date?: string;
  description?: string;
  locations?: string;
  url?: string;
  salary?: string;
  site?: string;
}

interface CareerjetResponse {
  type?: string;
  jobs?: CareerjetJob[];
  hits?: number;
  pages?: number;
}

/** locales اللي Careerjet بيغطيها في مصر والخليج */
const LOCALES: Array<{ locale: string; country: string; label: string }> = [
  { locale: 'en_EG', country: 'Egypt', label: 'مصر' },
  { locale: 'en_SA', country: 'Saudi Arabia', label: 'السعودية' },
  { locale: 'en_AE', country: 'United Arab Emirates', label: 'الإمارات' },
  { locale: 'en_KW', country: 'Kuwait', label: 'الكويت' },
  { locale: 'en_QA', country: 'Qatar', label: 'قطر' },
  { locale: 'en_BH', country: 'Bahrain', label: 'البحرين' },
];

export const careerjetSource: JobSource = {
  key: 'careerjet',
  name: 'Careerjet',
  type: 'api',

  isConfigured() {
    return Boolean(process.env.CAREERJET_AFFID?.trim());
  },

  async fetchJobs(): Promise<RawJob[]> {
    const affid = process.env.CAREERJET_AFFID?.trim();
    if (!affid) return [];

    const pages = Math.max(1, Math.min(3, Number(process.env.CAREERJET_PAGES) || 1));
    const jobs: RawJob[] = [];
    const seen = new Set<string>();

    for (const target of LOCALES) {
      for (let page = 1; page <= pages; page += 1) {
        const params = new URLSearchParams({
          locale_code: target.locale,
          keywords: process.env.CAREERJET_KEYWORDS ?? '',
          location: target.country,
          sort: 'date',
          pagesize: '99',
          page: String(page),
          affid,
          user_ip: '127.0.0.1',
          user_agent: 'WazefniBot/0.1',
        });

        let data: CareerjetResponse;
        try {
          data = await fetchJson<CareerjetResponse>(
            `https://public.api.careerjet.net/search?${params.toString()}`,
          );
        } catch (error) {
          console.warn(
            `[ingest:careerjet] ${target.label} page ${page} failed:`,
            (error as Error).message,
          );
          break;
        }

        if (!data.jobs?.length) break;

        for (const item of data.jobs) {
          if (!item.url || !item.title) continue;
          const externalId = item.url;
          if (seen.has(externalId)) continue;
          seen.add(externalId);

          const parts = (item.locations ?? '')
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean);

          jobs.push({
            externalId,
            title: item.title,
            company: item.company || 'شركة غير معلنة',
            description: item.description ?? '',
            url: item.url,
            city: parts.length > 1 ? parts[0] : null,
            country: target.country,
            salaryRaw: item.salary || null,
            postedAt: item.date ? new Date(item.date) : null,
          });
        }
      }
    }

    return jobs;
  },
};
