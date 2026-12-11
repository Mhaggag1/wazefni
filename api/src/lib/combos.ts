import { normalizeText } from './text';

/**
 * صفحات "تخصص × مدينة"، الشكل اللي بتظهر بيه في الموقع:
 *
 *   /وظائف/محاسبة-ومالية/المنصورة
 *
 * الـ URL عربي من الأول لسببين: ده اللي بيتكتب في نتائج البحث وفي الإعلانات،
 * والمنافسين الصغيرين في السوق العربي بيكسبوا بالظبط في النوع ده من الصفحات.
 * الـ slug العربي هنا ثابت ومكتوب في الكود (مش مشتق من اسم التصنيف)، عشان لو
 * اسم التصنيف اتغيّر في الداتا الرابط ميتغيّرش وتضيع الصفحة اللي جوجل فهرستها.
 */
const SPECIALTY_AR_SLUGS: Record<string, string> = {
  programming: 'برمجة-وتقنية',
  marketing: 'تسويق-ومحتوى',
  sales: 'مبيعات',
  finance: 'محاسبة-ومالية',
  engineering: 'هندسة',
  design: 'تصميم',
  education: 'تعليم-وتدريب',
  health: 'صحة-وطبي',
  management: 'إدارة-وموارد-بشرية',
  support: 'خدمة-عملاء',
  logistics: 'لوجستيك-ومشتريات',
  other: 'وظائف-أخرى',
};

/**
 * أقل عدد وظائف عشان الصفحة تدخل الـ sitemap وتترندر وقت البيلد.
 * الصفحة نفسها بتشتغل بوظيفة واحدة (مش بنحرق صفحة فيها إعلان حقيقي)،
 * بس بنسيبها noindex لحد ما المحتوى يستاهل يظهر في البحث.
 */
export const COMBO_SITEMAP_MIN_JOBS = 2;

/** الجزء العربي من الـ URL لتصنيف، مع بديل مشتق من الاسم لأي تصنيف جديد. */
export function specialtyPathSlug(category: { slug: string; name: string }): string {
  return SPECIALTY_AR_SLUGS[category.slug] ?? category.name.trim().replace(/\s+/g, '-');
}

/** الجزء العربي من الـ URL لمدينة. */
export function cityPathSlug(city: string): string {
  return city.trim().replace(/\s+/g, '-');
}

/** مسار الصفحة كامل، بيستخدمه الـ sitemap والـ API والواجهة. */
export function comboPath(category: { slug: string; name: string }, city: string): string {
  return `/وظائف/${encodeURIComponent(specialtyPathSlug(category))}/${encodeURIComponent(cityPathSlug(city))}`;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** مقارنة عربية متسامحة: أ/ا، ة/ه، ى/ي، التشكيل، والشرطات. */
function looseKey(value: string): string {
  return normalizeText(safeDecode(value).replace(/[-_]+/g, ' '));
}

/** التصنيف اللي بيطابق جزء الـ URL، بالـ slug العربي أو باسم التصنيف نفسه. */
export function matchSpecialty<T extends { slug: string; name: string }>(
  categories: T[],
  segment: string,
): T | null {
  const key = looseKey(segment);
  return (
    categories.find((category) => looseKey(specialtyPathSlug(category)) === key) ??
    categories.find((category) => looseKey(category.name) === key) ??
    categories.find((category) => looseKey(category.slug) === key) ??
    null
  );
}

/** المدينة اللي بيطابقها جزء الـ URL. */
export function matchCity(cities: string[], segment: string): string | null {
  const key = looseKey(segment);
  return cities.find((city) => looseKey(city) === key) ?? null;
}
