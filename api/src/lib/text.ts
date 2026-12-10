/**
 * أدوات تنظيف النصوص — مهمة جدًا للعربية:
 * نفس الوظيفة ممكن تتكتب "مطوّر" و"مطور" و"مُطَوِّر" — لازم تتوحّد قبل التكرار.
 */

const ARABIC_DIACRITICS = /[\u064B-\u0652\u0670\u0640]/g;

export function normalizeArabic(input: string): string {
  return input
    .replace(ARABIC_DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىي]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه');
}

/** توحيد قوي للمقارنة (dedupe) */
export function normalizeText(input: string): string {
  return normalizeArabic(input)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** تنظيف خفيف للعرض (بدون تغيير الحروف) */
export function normalizeWhitespace(input: string): string {
  return input.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

export function truncate(input: string, max: number): string {
  if (input.length <= max) return input;
  return `${input.slice(0, max - 1).trimEnd()}…`;
}

export function titleCase(input: string): string {
  return input
    .toLowerCase()
    .split(/\s+/)
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' ');
}

export interface SalaryRange {
  min: number | null;
  max: number | null;
  currency: string | null;
  period: 'month' | 'year' | null;
}

const CURRENCY_PATTERNS: Array<[RegExp, string]> = [
  [/(?:egp|le\b|ج\.?\s?م|جنيه|جنية)/i, 'EGP'],
  [/(?:sar|ريال|ر\.?\s?س)/i, 'SAR'],
  [/(?:aed|درهم|د\.?\s?إ)/i, 'AED'],
  [/(?:usd|us\$|\$|دولار)/i, 'USD'],
  [/(?:eur|€|يورو)/i, 'EUR'],
  [/(?:gbp|£|جنيه\s*استرليني)/i, 'GBP'],
  [/(?:kwd|دينار)/i, 'KWD'],
  [/(?:qar|قطري)/i, 'QAR'],
];

function toNumber(raw: string): number | null {
  const cleaned = raw.replace(/[,\s]/g, '');
  const kMatch = /^(\d+(?:\.\d+)?)k$/i.exec(cleaned);
  const value = kMatch ? Number(kMatch[1]) * 1000 : Number(cleaned);
  return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
}

/**
 * تحليل مرتبات نصية حرة ("15,000 - 25,000 EGP شهريًا").
 * ده heuristic — بنستخدمه فقط لو المصدر ماوفّرش حقول مرتبة.
 */
export function parseSalaryRange(input: string | number | null | undefined): SalaryRange | null {
  if (input === null || input === undefined) return null;
  const text = String(input).trim();
  if (!text) return null;

  const currency = CURRENCY_PATTERNS.find(([pattern]) => pattern.test(text))?.[1] ?? null;
  const period: SalaryRange['period'] = /(?:year|annual|annually|سنوي|سنويا|سنة|في السنة)/i.test(text)
    ? 'year'
    : /(?:month|monthly|شهر|شهري|شهريا)/i.test(text)
      ? 'month'
      : null;

  const numbers = [...text.matchAll(/(\d[\d,.\s]*\d|\d)\s*k?/gi)]
    .map((match) => toNumber(match[0].trim()))
    .filter((value): value is number => value !== null)
    .filter((value) => value >= 100); // تجاهل أرقام صغيرة (تواريخ/سنين خبرة)

  if (numbers.length === 0) return null;

  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  return { min, max: max === min ? null : max, currency, period };
}

const SKILL_ALIASES: Record<string, string> = {
  js: 'JavaScript',
  javascript: 'JavaScript',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  angular: 'Angular',
  react: 'React',
  'react.js': 'React',
  'reactjs': 'React',
  vue: 'Vue.js',
  'vue.js': 'Vue.js',
  nextjs: 'Next.js',
  'next.js': 'Next.js',
  node: 'Node.js',
  'node.js': 'Node.js',
  nodejs: 'Node.js',
  express: 'Express.js',
  nestjs: 'NestJS',
  python: 'Python',
  django: 'Django',
  flask: 'Flask',
  php: 'PHP',
  laravel: 'Laravel',
  java: 'Java',
  spring: 'Spring Boot',
  'c#': 'C#',
  '.net': '.NET',
  sql: 'SQL',
  mysql: 'MySQL',
  postgresql: 'PostgreSQL',
  postgres: 'PostgreSQL',
  mongodb: 'MongoDB',
  redis: 'Redis',
  docker: 'Docker',
  kubernetes: 'Kubernetes',
  aws: 'AWS',
  azure: 'Azure',
  git: 'Git',
  linux: 'Linux',
  html: 'HTML',
  css: 'CSS',
  sass: 'Sass',
  tailwind: 'Tailwind CSS',
  figma: 'Figma',
  photoshop: 'Adobe Photoshop',
  illustrator: 'Adobe Illustrator',
  xd: 'Adobe XD',
  seo: 'SEO',
  'google ads': 'Google Ads',
  'google analytics': 'Google Analytics',
  'meta ads': 'Meta Ads',
  'facebook ads': 'Meta Ads',
  excel: 'Excel',
  'power bi': 'Power BI',
  tableau: 'Tableau',
  sap: 'SAP',
  erp: 'ERP',
  crm: 'CRM',
  salesforce: 'Salesforce',
  'ui/ux': 'UI/UX Design',
  'ui': 'UI Design',
  'ux': 'UX Design',
  agile: 'Agile',
  scrum: 'Scrum',
  jira: 'Jira',
  flutter: 'Flutter',
  'react native': 'React Native',
  swift: 'Swift',
  kotlin: 'Kotlin',
  unity: 'Unity',
  seo_copywriting: 'SEO',
  marketing: 'التسويق',
  sales: 'المبيعات',
};

/** استخراج المهارات من نص حر (إنجليزي + عربي) */
export function extractSkills(text: string): string[] {
  const found = new Set<string>();
  const haystack = text.toLowerCase();

  for (const [alias, canonical] of Object.entries(SKILL_ALIASES)) {
    const isLatin = /[a-z]/.test(alias);
    const pattern = isLatin
      ? new RegExp(`(?<![a-z0-9+#.])${escapeRegExp(alias)}(?![a-z0-9+#])`, 'i')
      : new RegExp(escapeRegExp(alias), 'i');
    if (pattern.test(haystack)) found.add(canonical);
  }

  return [...found];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
