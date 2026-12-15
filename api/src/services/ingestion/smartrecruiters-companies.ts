/**
 * إعدادات مصدر SmartRecruiters.
 *
 * الـ API بتاعهم بيشتغل شركة شركة (مفيش بحث عام بيفلتر بالموقع)، فالقائمة دي
 * هي "الإعداد" اللي بيتكبر من غير ما يتغيّر كود:
 *
 *   SMART_RECRUITERS_COMPANIES="deliveryhero:Delivery Hero,sutherland:Sutherland"
 *   SMART_RECRUITERS_COUNTRIES="eg,sa,ae,kw,qa"
 *
 * الاسم اللي بعد النقطتين اختياري — الاسم الحقيقي بييجي من رد الـ API نفسه،
 * فاللي بيتكتب هنا احتياطي بس.
 */

export interface SmartRecruitersCompany {
  /** الجزء اللي في الرابط: api.smartrecruiters.com/v1/companies/{token}/postings */
  token: string;
  /** اسم احتياطي لو الـ API مرجّعش اسم الشركة */
  name?: string;
}

export interface SmartRecruitersCountry {
  /** كود الدولة في فلتر الـ API: ?country=eg */
  code: string;
  /** الاسم اللي بيتخزن في الداتابيز ويظهر في الفلتر */
  name: string;
}

/**
 * القائمة الافتراضية: شركات اتأكدنا إن ليها إعلانات مفتوحة في مصر والخليج
 * (١٥ ديسمبر ٢٠٢٦). كل اللي محتاج يتزود بيتزود من غير كود.
 */
export const DEFAULT_SMART_RECRUITERS_COMPANIES: SmartRecruitersCompany[] = [
  // مصر
  { token: 'deliveryhero', name: 'Delivery Hero' },
  { token: 'sutherland', name: 'Sutherland' },
  { token: 'leoni1', name: 'LEONI' },
  { token: 'homzmart', name: 'Homzmart' },
  { token: 'nilebits', name: 'NileBits' },
  { token: 'qima', name: 'QIMA' },
  { token: 'archirodongroup', name: 'Archirodon' },
  { token: 'egisgroup', name: 'Egis' },
  { token: 'lesaffre', name: 'Lesaffre' },
  { token: 'sanacommerce', name: 'Sana Commerce' },
  { token: 'redbull', name: 'Red Bull' },

  // الخليج
  { token: 'accorhotel', name: 'Accor' },
  { token: 'aecom2', name: 'AECOM' },
  { token: 'rhg', name: 'Radisson Hotel Group' },
  { token: 'ghobashgroup', name: 'Ghobash Group' },
  { token: 'etihadairways5', name: 'Etihad Airways' },
  { token: 'devoteam', name: 'Devoteam' },
  { token: 'rolandberger', name: 'Roland Berger' },
  { token: 'virtuaadvancedsolution', name: 'Virtua' },
  { token: 'sgs', name: 'SGS' },
  { token: 'sikaag', name: 'Sika' },
  { token: 'veoliaenvironnementsa', name: 'Veolia' },
  { token: 'besix', name: 'BESIX' },
  { token: 'turnertownsend', name: 'Turner & Townsend' },
  { token: 'internationalsosgovernmentmedicalservices', name: 'International SOS' },
  { token: 'coface', name: 'Coface' },
  { token: 'sapitbusinesssysteme', name: 'SAP IT Business Systeme' },
  { token: 'jobsforhumanity', name: 'Jobs for Humanity' },
  { token: 'medhuntrecruitmentltd', name: 'MedHunt Recruitment' },
  { token: 'schrder', name: 'Schröder' },
];

/** الدول اللي بنسحبها — دول مستهدفة في المشروع */
export const DEFAULT_SMART_RECRUITERS_COUNTRIES: SmartRecruitersCountry[] = [
  { code: 'eg', name: 'Egypt' },
  { code: 'sa', name: 'Saudi Arabia' },
  { code: 'ae', name: 'United Arab Emirates' },
  { code: 'kw', name: 'Kuwait' },
  { code: 'qa', name: 'Qatar' },
];

const COUNTRY_BY_CODE = new Map(
  DEFAULT_SMART_RECRUITERS_COUNTRIES.map((country) => [country.code, country.name]),
);

/** "eg,sa,AE" → [{code:'eg',name:'Egypt'}, ...] — الأكواد الغريبة بتتخطى */
export function parseCountries(value?: string | null): SmartRecruitersCountry[] {
  const raw = (value ?? '').trim();
  if (!raw) return DEFAULT_SMART_RECRUITERS_COUNTRIES;

  const countries = raw
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .map((code) => ({ code, name: COUNTRY_BY_CODE.get(code) ?? code.toUpperCase() }));

  return countries.length ? countries : DEFAULT_SMART_RECRUITERS_COUNTRIES;
}

/**
 * "deliveryhero:Delivery Hero, sutherland" → [{token:'deliveryhero',name:'Delivery Hero'}, {token:'sutherland'}]
 */
export function parseCompanies(value?: string | null): SmartRecruitersCompany[] {
  const raw = (value ?? '').trim();
  if (!raw) return DEFAULT_SMART_RECRUITERS_COMPANIES;

  const companies = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const [token, ...rest] = item.split(':');
      const name = rest.join(':').trim();
      return name ? { token: token.trim(), name } : { token: token.trim() };
    })
    .filter((company) => Boolean(company.token));

  return companies.length ? companies : DEFAULT_SMART_RECRUITERS_COMPANIES;
}

export function smartRecruitersCompanies(): SmartRecruitersCompany[] {
  return parseCompanies(process.env.SMART_RECRUITERS_COMPANIES);
}

export function smartRecruitersCountries(): SmartRecruitersCountry[] {
  return parseCountries(process.env.SMART_RECRUITERS_COUNTRIES);
}
