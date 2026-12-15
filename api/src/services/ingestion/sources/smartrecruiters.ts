import { decodeEntities, stripHtml } from '../../../lib/html';
import { fetchJson } from '../../../lib/fetch';
import {
  smartRecruitersCompanies,
  smartRecruitersCountries,
  type SmartRecruitersCompany,
  type SmartRecruitersCountry,
} from '../smartrecruiters-companies';
import type { JobSource, RawJob } from '../types';

/**
 * SmartRecruiters — الـ Posting API العام بتاعهم.
 *
 * الإعلانات دي بتاعة الشركة نفسها (career site)، مش نسخة مجمّعة من موقع تاني،
 * والرابط بيروح على صفحة الإعلان الحقيقية. مفيش مفتاح: الـ postings العامة
 * بتتقرأ من غير تسجيل دخول.
 *
 * الخطوتين:
 *   1. قائمة: /v1/companies/{token}/postings?country=eg&limit=100
 *   2. تفاصيل: /v1/companies/{token}/postings/{id} — فيها الوصف الكامل،
 *      الراتب لو مكتوب، وخانة active اللي بنفلتر بيها.
 *
 * الفلترة على حقول حقيقية (كود الدولة في الـ API)، مش على نص بحث، عشان
 * مانسحبش وظايف من برّه مصر والخليج.
 */

const LIST_LIMIT = 100;
const MAX_LIST_PAGES = 3;
const DETAIL_CONCURRENCY = 4;
const REQUEST_TIMEOUT_MS = 20_000;
/** فاصل صغير بين الطلبات — المصدر عام ومجاني، مانضربهوش */
const POLITE_DELAY_MS = 120;

interface SrLocation {
  city?: string | null;
  region?: string | null;
  country?: string | null;
  fullLocation?: string | null;
  remote?: boolean | null;
  hybrid?: boolean | null;
}

interface SrPostingSummary {
  id: string;
  name: string;
  releasedDate?: string | null;
  location?: SrLocation | null;
  company?: { identifier?: string | null; name?: string | null } | null;
  typeOfEmployment?: { label?: string | null } | null;
}

interface SrPostingsResponse {
  totalFound?: number;
  content?: SrPostingSummary[];
}

interface SrSection {
  title?: string | null;
  text?: string | null;
}

interface SrDetail extends SrPostingSummary {
  active?: boolean | null;
  visibility?: string | null;
  postingUrl?: string | null;
  applyUrl?: string | null;
  jobAd?: { sections?: Record<string, SrSection> | null } | null;
  compensation?: {
    min?: number | null;
    max?: number | null;
    currency?: string | null;
    period?: string | null;
  } | null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toDate(value?: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toText(html?: string | null): string {
  if (!html) return '';
  return stripHtml(decodeEntities(html)).replace(/\n{3,}/g, '\n\n').trim();
}

const SECTION_ORDER = ['jobDescription', 'companyDescription', 'qualifications', 'additionalInformation'];

function sectionsToHtml(sections?: Record<string, SrSection> | null): string | null {
  if (!sections) return null;
  const keys = [
    ...SECTION_ORDER.filter((key) => sections[key]),
    ...Object.keys(sections).filter((key) => !SECTION_ORDER.includes(key)),
  ];

  const parts = keys
    .map((key) => {
      const section = sections[key];
      const text = (section?.text ?? '').trim();
      if (!text) return '';
      return `<h3>${section?.title ?? ''}</h3>${text}`.trim();
    })
    .filter(Boolean);

  return parts.length ? parts.join('\n') : null;
}

function periodOf(value?: string | null): 'month' | 'year' | null {
  const period = (value ?? '').toLowerCase();
  if (!period) return null;
  if (period.startsWith('month')) return 'month';
  if (period.startsWith('year') || period.startsWith('annual')) return 'year';
  return null;
}

function salaryRawOf(detail: SrDetail): string | null {
  const compensation = detail.compensation;
  if (!compensation) return null;
  const { min, max, currency } = compensation;
  if (!min && !max) return null;

  const range =
    min && max ? `${min}–${max}` : String(min ?? max);
  return [range, currency].filter(Boolean).join(' ');
}

function cityOf(location?: SrLocation | null): string | null {
  if (!location) return null;
  if (location.city) return location.city;
  const parts = (location.fullLocation ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length ? parts[0] : null;
}

async function listPostings(
  company: SmartRecruitersCompany,
  country: SmartRecruitersCountry,
): Promise<SrPostingSummary[]> {
  const postings: SrPostingSummary[] = [];
  let offset = 0;

  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    const url =
      `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(company.token)}/postings` +
      `?country=${encodeURIComponent(country.code)}&limit=${LIST_LIMIT}&offset=${offset}`;

    const data = await fetchJson<SrPostingsResponse>(url, {}, REQUEST_TIMEOUT_MS);
    const content = data.content ?? [];
    postings.push(...content);

    const total = data.totalFound ?? 0;
    offset += content.length;
    if (content.length < LIST_LIMIT || offset >= total) break;
    await sleep(POLITE_DELAY_MS);
  }

  return postings;
}

async function fetchDetail(company: SmartRecruitersCompany, id: string): Promise<SrDetail> {
  const url = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(company.token)}/postings/${encodeURIComponent(id)}`;
  return fetchJson<SrDetail>(url, {}, REQUEST_TIMEOUT_MS);
}

function toRawJob(
  detail: SrDetail,
  company: SmartRecruitersCompany,
  country: SmartRecruitersCountry,
): RawJob | null {
  if (!detail.active) return null;
  if (detail.visibility && detail.visibility !== 'PUBLIC') return null;

  const url = detail.postingUrl ?? `https://jobs.smartrecruiters.com/${company.token}/${detail.id}`;
  const descriptionHtml = sectionsToHtml(detail.jobAd?.sections);
  const description = toText(descriptionHtml);

  return {
    externalId: `smartrecruiters:${company.token}:${detail.id}`,
    title: detail.name,
    company: detail.company?.name || company.name || company.token,
    description,
    descriptionHtml,
    url,
    city: cityOf(detail.location),
    country: country.name,
    isRemote: Boolean(detail.location?.remote),
    employmentType: detail.typeOfEmployment?.label ?? null,
    salaryMin: detail.compensation?.min ?? null,
    salaryMax: detail.compensation?.max ?? null,
    salaryRaw: salaryRawOf(detail),
    currency: detail.compensation?.currency ?? null,
    salaryPeriod: periodOf(detail.compensation?.period),
    postedAt: toDate(detail.releasedDate),
  };
}

/** تشغيل التفاصيل على دفعات صغيرة — أسرع من واحد ورا التاني، وأهدى من كله مرة واحدة */
async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let cursor = 0;

  async function run(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index]);
      await sleep(POLITE_DELAY_MS);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

export const smartRecruitersSource: JobSource = {
  key: 'smartrecruiters',
  name: 'SmartRecruiters',
  type: 'api',

  isConfigured() {
    return smartRecruitersCompanies().length > 0;
  },

  async fetchJobs(): Promise<RawJob[]> {
    const companies = smartRecruitersCompanies();
    const countries = smartRecruitersCountries();
    const maxAgeDays = Number(process.env.SMART_RECRUITERS_MAX_AGE_DAYS) || 45;
    const maxDetails = Number(process.env.SMART_RECRUITERS_MAX_DETAILS) || 250;
    const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;

    const candidates: Array<{
      company: SmartRecruitersCompany;
      country: SmartRecruitersCountry;
      posting: SrPostingSummary;
    }> = [];
    const seen = new Set<string>();

    for (const country of countries) {
      for (const company of companies) {
        try {
          const postings = await listPostings(company, country);
          let kept = 0;

          for (const posting of postings) {
            if (!posting.id || !posting.name) continue;
            const posted = toDate(posting.releasedDate);
            // الإعلان القديم بيتشال من القائمة، بس اللي لسه مفتوح بيتسحب في أول تشغيل
            if (posted && posted.getTime() < cutoff) continue;
            if (seen.has(posting.id)) continue;
            seen.add(posting.id);
            candidates.push({ company, country, posting });
            kept += 1;
          }

          console.log(
            `[ingest:smartrecruiters] ${company.token}/${country.code}: ${postings.length} إعلان، ${kept} جديد للفحص`,
          );
        } catch (error) {
          // شركة أو دولة بتفشل ميتوقفش الباقي
          console.warn(
            `[ingest:smartrecruiters] ${company.token}/${country.code} failed:`,
            (error as Error).message,
          );
        }

        await sleep(POLITE_DELAY_MS);
      }
    }

    // الأحدث الأول، وبعدين سقف لعدد طلبات التفاصيل عشان التشغيل ميطولش
    candidates.sort((a, b) => {
      const aTime = toDate(a.posting.releasedDate)?.getTime() ?? 0;
      const bTime = toDate(b.posting.releasedDate)?.getTime() ?? 0;
      return bTime - aTime;
    });

    // تخطّي أول N مرشح — للتشغيل على دفعات من غير ما نعيد نفس الأحدث كل مرة
    const skip = Number(process.env.SMART_RECRUITERS_SKIP) || 0;
    const selected = candidates.slice(skip, skip + maxDetails);
    if (selected.length < candidates.length) {
      console.log(
        `[ingest:smartrecruiters] سقف التفاصيل ${maxDetails} — فحصنا ${selected.length} من ${candidates.length}`,
      );
    }

    const details = await mapWithConcurrency(selected, DETAIL_CONCURRENCY, async (item) => {
      try {
        const detail = await fetchDetail(item.company, item.posting.id);
        return toRawJob(detail, item.company, item.country);
      } catch (error) {
        console.warn(
          `[ingest:smartrecruiters] ${item.company.token}/${item.posting.id} failed:`,
          (error as Error).message,
        );
        return null;
      }
    });

    const jobs = details.filter((job): job is RawJob => job !== null);
    const closed = details.length - jobs.length;
    console.log(
      `[ingest:smartrecruiters] ${jobs.length} إعلان مفتوح من ${details.length} فحص (${closed} مقفول/مخفي)`,
    );

    return jobs;
  },
};
