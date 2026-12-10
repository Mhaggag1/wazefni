import { fingerprintOf, uniqueSlug } from '../../lib/slug';
import { decodeEntities, sanitizeHtml, stripHtml } from '../../lib/html';
import { parseSalaryRange, truncate, extractSkills } from '../../lib/text';
import {
  detectCategory,
  detectEmploymentType,
  detectRemote,
  detectRemoteRegion,
  detectSeniority,
} from './taxonomy';
import type { RawJob } from './types';

export interface NormalizedJob {
  title: string;
  description: string;
  descriptionHtml: string | null;
  company: string;
  city: string | null;
  country: string | null;
  isRemote: boolean;
  remoteRegion: string | null;
  employmentType: string | null;
  seniority: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  salaryPeriod: 'month' | 'year' | null;
  sourceUrl: string;
  externalId: string;
  postedAt: Date | null;
  categorySlug: string;
  skills: string[];
  fingerprint: string;
  slug: string;
}

const VALID_URL = /^https?:\/\//i;

/** مكان بيوصف نطاق ريموت مش دولة ("Home based - EMEA"، "Worldwide"، "Remote") */
const REMOTE_PLACE =
  /^(home[\s-]*based|remote|anywhere|worldwide|global|distributed|fully remote|work from home|wfh|emea|mena|apac|americas|latam|europe)\b/i;

/** أسماء الدول بالإنجليزي/الأكواد → تسمية عربية موحّدة (عشان الفلاتر متبقاش مكررة) */
const COUNTRY_LABELS: Record<string, string> = {
  egypt: 'مصر',
  eg: 'مصر',
  'saudi arabia': 'السعودية',
  ksa: 'السعودية',
  sa: 'السعودية',
  'united arab emirates': 'الإمارات',
  uae: 'الإمارات',
  ae: 'الإمارات',
  emirates: 'الإمارات',
  kuwait: 'الكويت',
  kw: 'الكويت',
  qatar: 'قطر',
  qa: 'قطر',
  bahrain: 'البحرين',
  bh: 'البحرين',
  oman: 'عمان',
  om: 'عمان',
  jordan: 'الأردن',
  jo: 'الأردن',
};

/** أشهر مدن مصر والخليج → تسمية عربية موحّدة */
const CITY_LABELS: Record<string, string> = {
  cairo: 'القاهرة',
  'new cairo': 'القاهرة الجديدة',
  alexandria: 'الإسكندرية',
  giza: 'الجيزة',
  '6th of october': 'السادس من أكتوبر',
  'sheikh zayed': 'الشيخ زايد',
  'sheikh zayed city': 'الشيخ زايد',
  riyadh: 'الرياض',
  jeddah: 'جدة',
  dammam: 'الدمام',
  khobar: 'الخبر',
  'al khobar': 'الخبر',
  makkah: 'مكة',
  mecca: 'مكة',
  medina: 'المدينة المنورة',
  dubai: 'دبي',
  'abu dhabi': 'أبوظبي',
  sharjah: 'الشارقة',
  ajman: 'عجمان',
  'kuwait city': 'مدينة الكويت',
  doha: 'الدوحة',
  manama: 'المنامة',
  muscat: 'مسقط',
  amman: 'عمّان',
};

function label(value: string | null | undefined, map: Record<string, string>): string | null {
  const text = value?.replace(/\s+/g, ' ').trim();
  if (!text) return null;
  return map[text.toLowerCase()] ?? text;
}

function cleanCompany(name: string): string {
  return name.replace(/\s+/g, ' ').replace(/[|•]+$/g, '').trim().slice(0, 120);
}

function validDate(value: Date | null | undefined, fallback: Date): Date {
  if (!value) return fallback;
  const time = value.getTime();
  const now = Date.now();
  if (Number.isNaN(time)) return fallback;
  if (time > now + 86_400_000) return fallback; // تاريخ في المستقبل = غلط
  if (time < now - 1000 * 60 * 60 * 24 * 365) return fallback; // أقدم من سنة = غير مفيد
  return value;
}

/**
 * يحوّل أي RawJob لشكل موحّد + يستخرج التصنيف والمهارات والمرتب لو ناقص.
 * بيرمي خطأ لو الوظيفة غير صالحة (بدون عنوان/شركة/رابط).
 */
export function normalizeRawJob(raw: RawJob, now = new Date()): NormalizedJob {
  const title = decodeEntities(raw.title ?? '').replace(/\s+/g, ' ').trim();
  const company = cleanCompany(decodeEntities(raw.company ?? ''));
  const url = (raw.url ?? '').trim();

  if (!title || !company) throw new Error('وظيفة بدون عنوان أو شركة');
  if (!VALID_URL.test(url)) throw new Error(`رابط غير صالح: ${url || '(فاضي)'}`);

  const rawHtml = raw.descriptionHtml ?? null;
  let description = stripHtml(rawHtml ?? raw.description ?? '');
  if (description.length < 40) {
    description = stripHtml(`${raw.description ?? ''} ${rawHtml ?? ''}`);
  }
  if (!description) description = `${title} في ${company}`;

  const searchText = `${title}\n${description}\n${raw.employmentType ?? ''}`;
  const category = detectCategory(searchText);

  // بناخد المرتب من حقول المصدر بس. الوصف الحر بيحتوي أرقام مالهاش علاقة
  // بالمرتب (ميزانية تدريب، حوافز بالنسبة المئوية) فاستخراجه من النص بيعطي أرقام غلط.
  const parsedSalary = parseSalaryRange(
    raw.salaryRaw || [raw.salaryMin, raw.salaryMax, raw.currency].filter(Boolean).join(' '),
  );

  const salaryMin = raw.salaryMin ?? parsedSalary?.min ?? null;
  const salaryMax = raw.salaryMax ?? parsedSalary?.max ?? null;

  let country = label(raw.country, COUNTRY_LABELS);
  let city = label(raw.city, CITY_LABELS);
  // لو المصدر حط اسم الدولة في خانة المدينة (مثل "Egypt") نعتبرها غير محددة
  if (city && country && (city === country || COUNTRY_LABELS[city.toLowerCase()] === country)) {
    city = null;
  }
  const placeText = `${raw.city ?? ''} ${raw.country ?? ''}`.trim();
  const remotePlace = Boolean(placeText) && REMOTE_PLACE.test(placeText);
  // "Home based - EMEA" أو "Worldwide" مش دولة — بتتحول لنطاق ريموت
  if (remotePlace) {
    city = null;
    country = null;
  }
  // لو المصدر قال صراحة إنها مش ريموت، بنثق فيه؛ لو سايبها فاضية بنستنتج من النص
  const isRemote =
    raw.isRemote === false
      ? remotePlace
      : Boolean(raw.isRemote) || remotePlace || detectRemote(searchText);
  // نطاق الريموت: من المصدر لو بيحدده، وإلا من نص الإعلان/الموقع
  const remoteRegion = isRemote
    ? (raw.remoteRegion ?? detectRemoteRegion(placeText, searchText))
    : null;

  const fingerprint = fingerprintOf([title, company, city ?? (isRemote ? 'remote' : '')]);

  return {
    title: truncate(title, 160),
    description: truncate(description, 20_000),
    descriptionHtml: rawHtml ? sanitizeHtml(rawHtml) : null,
    company: truncate(company, 120),
    city,
    country,
    isRemote,
    remoteRegion,
    employmentType: raw.employmentType ?? detectEmploymentType(searchText) ?? 'full-time',
    seniority: detectSeniority(title),
    salaryMin,
    salaryMax,
    currency: raw.currency ?? parsedSalary?.currency ?? null,
    salaryPeriod: raw.salaryPeriod ?? parsedSalary?.period ?? null,
    sourceUrl: url,
    externalId: String(raw.externalId),
    postedAt: raw.postedAt ? validDate(raw.postedAt, now) : now,
    categorySlug: category.slug,
    skills: extractSkills(searchText),
    fingerprint,
    slug: uniqueSlug(title, `${company}|${url}|${raw.externalId}`),
  };
}

