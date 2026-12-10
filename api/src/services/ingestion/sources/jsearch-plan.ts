import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { env } from '../../../env';

/**
 * مصفوفة JSearch: (دور × دولة) بدل استعلام واحد.
 *
 * - المصفوفة نفسها في `api/config/jsearch.json` (تعديل بدون كود)،
 *   ويمكن تجاوزها من الـ env: JSEARCH_ROLES و JSEARCH_COUNTRIES.
 * - كل تشغيل بياخد شريحة من المصفوفة بحد أقصى JSEARCH_MAX_REQUESTS_PER_RUN،
 *   وبيلف عليها (rotation) عشان كل الأدوار/الدول تتغطى مع الوقت من غير ما تعدي الكوتة.
 * - الكوتة اليومية والشهرية بتتسجّل في ملف حالة صغير (api/.cache/jsearch-usage.json)
 *   عشان إعادة تشغيل السيرفر ماتضيّعش الحساب.
 */

export interface JSearchRole {
  key: string;
  query: string;
}

export interface JSearchCountry {
  code: string;
  name: string;
  label: string;
}

export interface JSearchQuery {
  roleKey: string;
  role: string;
  countryCode: string;
  countryName: string;
  countryLabel: string;
  /** نص الاستعلام اللي بيتبعت فعلًا لـ JSearch */
  query: string;
}

export interface JSearchUsage {
  month: string;
  monthCount: number;
  day: string;
  dayCount: number;
  cursor: number;
}

export interface JSearchLimits {
  perRun: number;
  daily: number;
  monthly: number;
}

export interface JSearchPlan {
  queries: JSearchQuery[];
  matrixSize: number;
  pages: number;
  /** عدد طلبات الـ API اللي هتتنفذ في التشغيل ده */
  requests: number;
  intervalMs: number;
  datePosted: string;
  usage: JSearchUsage;
  limits: JSearchLimits;
  /** لو الخطة فاضية: السبب */
  note: string;
  configPath: string;
  statePath: string;
}

interface JSearchConfig {
  datePosted?: string;
  roles: JSearchRole[];
  countries: JSearchCountry[];
}

const FALLBACK_ROLES: JSearchRole[] = [
  { key: 'software', query: 'software developer' },
  { key: 'accounting', query: 'accountant' },
  { key: 'sales', query: 'sales representative' },
];

const FALLBACK_COUNTRIES: JSearchCountry[] = [
  { code: 'eg', name: 'Egypt', label: 'مصر' },
  { code: 'sa', name: 'Saudi Arabia', label: 'السعودية' },
  { code: 'ae', name: 'United Arab Emirates', label: 'الإمارات' },
  { code: 'kw', name: 'Kuwait', label: 'الكويت' },
  { code: 'qa', name: 'Qatar', label: 'قطر' },
];

function apiRoot(): string {
  // الأوامر بتتشافي من مجلد api (npm --prefix api)، وبنغطي حالة التشغيل من الجذر كمان
  const cwd = process.cwd();
  return existsSync(resolve(cwd, 'prisma', 'schema.prisma')) ? cwd : resolve(cwd, 'api');
}

export function configPath(): string {
  if (env.jsearch.configFile) return resolve(process.cwd(), env.jsearch.configFile);
  return resolve(apiRoot(), 'config', 'jsearch.json');
}

export function statePath(): string {
  if (env.jsearch.stateFile) return resolve(process.cwd(), env.jsearch.stateFile);
  return resolve(apiRoot(), '.cache', 'jsearch-usage.json');
}

function normalizeRole(value: unknown): JSearchRole | null {
  if (typeof value === 'string') {
    const query = value.trim();
    return query ? { key: query.toLowerCase().replace(/\s+/g, '-'), query } : null;
  }
  if (value && typeof value === 'object') {
    const role = value as Partial<JSearchRole>;
    const query = typeof role.query === 'string' ? role.query.trim() : '';
    if (!query) return null;
    return { key: (role.key ?? query).toString().trim(), query };
  }
  return null;
}

function normalizeCountry(value: unknown): JSearchCountry | null {
  if (value && typeof value === 'object') {
    const country = value as Partial<JSearchCountry>;
    const code = typeof country.code === 'string' ? country.code.trim().toLowerCase() : '';
    if (!code) return null;
    return {
      code,
      name: (country.name ?? code).toString().trim(),
      label: (country.label ?? country.name ?? code).toString().trim(),
    };
  }
  return null;
}

/** بيقرأ config/jsearch.json، وأي مشكلة بترجع للقيم الافتراضية بدل ما توقف السحب */
export function readJSearchConfig(): JSearchConfig {
  const path = configPath();
  let parsed: Partial<JSearchConfig> = {};

  if (existsSync(path)) {
    try {
      parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<JSearchConfig>;
    } catch (error) {
      console.warn(`[jsearch] ملف المصفوفة غير صالح (${path}):`, (error as Error).message);
    }
  } else {
    console.warn(`[jsearch] مفيش ملف مصفوفة في ${path} — هستخدم القيم الافتراضية`);
  }

  const fileRoles = Array.isArray(parsed.roles)
    ? parsed.roles.map(normalizeRole).filter((role): role is JSearchRole => role !== null)
    : [];

  const fileCountries = Array.isArray(parsed.countries)
    ? parsed.countries.map(normalizeCountry).filter((country): country is JSearchCountry => country !== null)
    : [];

  // env بيتغلب على الملف
  const envRoles = env.jsearch.roles
    .map(normalizeRole)
    .filter((role): role is JSearchRole => role !== null);

  const roles = envRoles.length ? envRoles : fileRoles.length ? fileRoles : FALLBACK_ROLES;

  const baseCountries = fileCountries.length ? fileCountries : FALLBACK_COUNTRIES;
  const wanted = env.jsearch.countries;
  const countries = wanted.length
    ? baseCountries.filter((country) => wanted.includes(country.code))
    : baseCountries;

  return {
    datePosted: parsed.datePosted,
    roles,
    countries: countries.length ? countries : baseCountries,
  };
}

/**
 * ترتيب المصفوفة: دور أولًا وبعده الدول، فالـ rotation بيمشي على كل الدول
 * قبل ما يبدأ الدور اللي بعده — يعني أي شريحة بتغطي الخمس دول.
 */
export function buildJSearchMatrix(): JSearchQuery[] {
  const config = readJSearchConfig();
  const matrix: JSearchQuery[] = [];

  for (const role of config.roles) {
    for (const country of config.countries) {
      matrix.push({
        roleKey: role.key,
        role: role.query,
        countryCode: country.code,
        countryName: country.name,
        countryLabel: country.label,
        query: `${role.query} in ${country.name}`,
      });
    }
  }

  return matrix;
}

function periodKeys(now: Date): { month: string; day: string } {
  return {
    month: `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`,
    day: now.toISOString().slice(0, 10),
  };
}

/** بيقرأ الاستهلاك، وبيصفّر العدادات لو الشهر/اليوم اتغير */
export function readJSearchUsage(now = new Date()): JSearchUsage {
  const { month, day } = periodKeys(now);
  const path = statePath();
  let stored: Partial<JSearchUsage> = {};

  if (existsSync(path)) {
    try {
      stored = JSON.parse(readFileSync(path, 'utf8')) as Partial<JSearchUsage>;
    } catch {
      stored = {};
    }
  }

  return {
    month,
    monthCount: stored.month === month ? Number(stored.monthCount) || 0 : 0,
    day,
    dayCount: stored.day === day ? Number(stored.dayCount) || 0 : 0,
    cursor: Number(stored.cursor) || 0,
  };
}

function writeJSearchUsage(usage: JSearchUsage): void {
  const path = statePath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(usage, null, 2)}\n`);
}

/**
 * خطة التشغيل: الشريحة اللي هتتنفذ الآن مع حدود الكوتة.
 * نفس الدالة بتستخدمها الـ dry run عشان اللي بيتعرض هو اللي هيتنفذ فعلًا.
 */
export function planJSearchRun(now = new Date()): JSearchPlan {
  const matrix = buildJSearchMatrix();
  const pages = env.jsearch.pages;
  const usage = readJSearchUsage(now);
  const limits: JSearchLimits = {
    perRun: env.jsearch.maxRequestsPerRun,
    daily: env.jsearch.dailyBudget,
    monthly: env.jsearch.monthlyBudget,
  };

  const base = {
    matrixSize: matrix.length,
    pages,
    intervalMs: env.jsearch.minIntervalMs,
    datePosted: env.jsearch.datePosted || readJSearchConfig().datePosted || 'month',
    usage,
    limits,
    configPath: configPath(),
    statePath: statePath(),
  };

  if (!matrix.length) {
    return { ...base, queries: [], requests: 0, note: 'المصفوفة فاضية (مفيش أدوار أو دول)' };
  }

  const remainingDaily = limits.daily - usage.dayCount;
  const remainingMonthly = limits.monthly - usage.monthCount;
  const available = Math.min(limits.perRun, remainingDaily, remainingMonthly);
  const maxQueries = Math.floor(available / pages);

  if (maxQueries <= 0) {
    const reason =
      remainingMonthly <= 0
        ? `الكوتة الشهرية خلصت (${usage.monthCount}/${limits.monthly})`
        : remainingDaily <= 0
          ? `كوتة اليوم خلصت (${usage.dayCount}/${limits.daily})`
          : 'الحد الأقصى للطلب الواحد أصغر من عدد الصفحات';
    return { ...base, queries: [], requests: 0, note: reason };
  }

  const start = usage.cursor % matrix.length;
  const queries: JSearchQuery[] = [];
  for (let index = 0; index < Math.min(maxQueries, matrix.length); index += 1) {
    queries.push(matrix[(start + index) % matrix.length]);
  }

  return {
    ...base,
    queries,
    requests: queries.length * pages,
    note: queries.length < matrix.length ? 'شريحة من المصفوفة — الباقي في التشغيل اللي بعده' : '',
  };
}

/** بيسجّل الطلبات اللي اتصرفت (حتى لو رجعت 429) وبيحرّك مؤشر الـ rotation */
export function recordJSearchUsage(requests: number, queriesUsed: number, now = new Date()): void {
  if (requests <= 0 && queriesUsed <= 0) return;

  const usage = readJSearchUsage(now);
  const matrixSize = buildJSearchMatrix().length || 1;

  writeJSearchUsage({
    ...usage,
    monthCount: usage.monthCount + requests,
    dayCount: usage.dayCount + requests,
    cursor: (usage.cursor + queriesUsed) % matrixSize,
  });
}

/** عنوان الطلب — بيستخدمه الـ dry run كمان (من غير المفتاح) */
export function jsearchRequestUrl(query: JSearchQuery, page: number, datePosted: string): string {
  const params = new URLSearchParams({
    query: query.query,
    page: String(page),
    num_pages: '1',
    country: query.countryCode,
    date_posted: datePosted,
  });
  return `https://${env.jsearch.host}/search?${params.toString()}`;
}
