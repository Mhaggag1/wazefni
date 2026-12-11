import { isKnownCity, toCitySlug } from './city-slug';
import { normalizeText } from './text';

/**
 * المنطقة اللي الموقع بيخدمها: مصر والخليج والشام وشمال أفريقيا.
 *
 * قايمة المدن في الموقع كانت بتتبني من "أكتر ٤٠ مدينة فيها وظائف" على مستوى
 * العالم كله، فمدن أمريكية وأوروبية (سان فرانسيسكو، سياتل، شيكاغو، تورونتو،
 * فانكوفر، زيوريخ) كانت بتاخد مكان مدن مصرية وخليجية، رغم إن كل إعلاناتها
 * مش محلية ولا ليها علاقة بجمهور الموقع. الفلتر هنا بيرجّع الأولوية للمدن
 * اللي فعلاً فيها سوق بنخدمه.
 */
const TARGET_COUNTRY_NAMES = [
  'مصر',
  'السعودية',
  'الإمارات',
  'الكويت',
  'قطر',
  'البحرين',
  'عمان',
  'عُمان',
  'الأردن',
  'لبنان',
  'المغرب',
  'تونس',
  'الجزائر',
  'العراق',
  'اليمن',
  'السودان',
  'ليبيا',
  'فلسطين',
  'سوريا',
];

const TARGET_COUNTRIES = new Set(TARGET_COUNTRY_NAMES.map(normalizeText));

export function isTargetCountry(country: string | null | undefined): boolean {
  if (!country) return false;
  return TARGET_COUNTRIES.has(normalizeText(country));
}

/**
 * المدن اللي بنضمن ظهورها في الموقع أول ما يبقى فيها وظيفة واحدة، بغض النظر
 * عن ترتيبها بالعدد. الترتيب هنا هو ترتيب العرض.
 *
 * المدن دي بتتولّد من الداتا نفسها: مدينة من غير وظايف مالهاش صفحة، عشان
 * ميبقاش عندنا صفحات فاضية. يعني المنصورة وطنطا هتظهر أول ما ينزل فيهم
 * إعلان، من غير أي تعديل كود.
 */
export const PRIORITY_CITIES = [
  'القاهرة',
  'الجيزة',
  'الإسكندرية',
  'المنصورة',
  'طنطا',
  'الرياض',
  'جدة',
  'الدمام',
  'مكة المكرمة',
  'المدينة المنورة',
  'الخبر',
  'دبي',
  'أبوظبي',
  'الشارقة',
  'الدوحة',
  'مدينة الكويت',
  'المنامة',
  'مسقط',
  'عمّان',
];

const PRIORITY_INDEX = new Map(PRIORITY_CITIES.map((city, index) => [normalizeText(city), index]));

const NO_PRIORITY = Number.MAX_SAFE_INTEGER;

/** ترتيب المدينة في قايمة الأولوية، رقم صغير = بتتقدّم. */
export function priorityRank(city: string): number {
  return PRIORITY_INDEX.get(normalizeText(city)) ?? NO_PRIORITY;
}

/**
 * هل المدينة دي من سوقنا؟
 *
 * المصادر ساعات بتبعت المدينة من غير دولة (٣٧ إعلان في أبوظبي من غير دولة
 * في الداتا الحقيقية)، فلو اعتمدنا على الدولة بس هنخسر مدن كتير. بنعتبرها
 * محلية لو الدولة من المنطقة، أو المدينة في قايمة الأولوية، أو معروفة في
 * قاموس مدن مصر والخليج.
 */
export function isLocalCity(city: string, country: string | null | undefined): boolean {
  return isTargetCountry(country) || priorityRank(city) !== NO_PRIORITY || isKnownCity(city);
}

export interface CityAggregate {
  city: string;
  slug: string;
  country: string | null;
  jobsCount: number;
}

export interface CityCountRow {
  city: string | null;
  country: string | null;
  jobsCount: number;
}

/**
 * قايمة المدن اللي بتظهر في /cities وفي الـ sitemap: مدن المنطقة بس،
 * أولوية الأول لمين في القايمة المنسّقة بعدين الأعلى عدًدا.
 */
export function curateCities(rows: CityCountRow[], limit = 40): CityAggregate[] {
  const bySlug = new Map<string, CityAggregate>();

  for (const row of rows) {
    const city = row.city?.trim();
    if (!city || city.length < 2) continue;
    if (!isLocalCity(city, row.country)) continue;

    const slug = toCitySlug(city);
    const existing = bySlug.get(slug);
    if (existing) {
      existing.jobsCount += row.jobsCount;
      existing.country = existing.country ?? row.country;
      continue;
    }
    bySlug.set(slug, { city, slug, country: row.country, jobsCount: row.jobsCount });
  }

  // مدينة بوظيفة واحدة ومش من المدن المعروفة (زي "Africa" اللي بتيجي في خانة
  // المدينة من بعض المصادر) مش بتعمل صفحة، نفس قاعدة التركيبات.
  const meaningful = [...bySlug.values()].filter(
    (row) => row.jobsCount >= 2 || priorityRank(row.city) !== NO_PRIORITY || isKnownCity(row.city),
  );

  return meaningful
    .sort(
      (a, b) =>
        priorityRank(a.city) - priorityRank(b.city) ||
        b.jobsCount - a.jobsCount ||
        a.city.localeCompare(b.city, 'ar'),
    )
    .slice(0, limit);
}
