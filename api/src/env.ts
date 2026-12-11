import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'dotenv';

/**
 * بنقرأ .env من مكان الملف نفسه مش من فولدر التشغيل، عشان مايفرقش تشغّل من api/ ولا من روت الريبو.
 * api/.env هو الأساس، و.env اللي في روت الريبو بيكمّل أي متغير ناقص (لو موجود).
 * القيمة الفاضية بتتعتبر "مش متظبطة" — عشان ملف api/.env اللي بيتولد من .env.example
 * ميقفلش على مفتاح حقيقي موجود في .env التاني أو في متغيرات النظام.
 */
for (const file of [join(__dirname, '..', '.env'), join(__dirname, '..', '..', '.env')]) {
  if (!existsSync(file)) continue;
  for (const [key, value] of Object.entries(parse(readFileSync(file)))) {
    if (!process.env[key]?.trim()) process.env[key] = value;
  }
}

function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function list(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

const databaseUrl = process.env.DATABASE_URL?.trim() || 'file:./dev.db';

// Prisma يحل مسار SQLite نسبةً لمجلد prisma/ — نوحّده هنا
if (databaseUrl.startsWith('file:')) {
  process.env.DATABASE_URL = databaseUrl;
}

export const env = {
  port: num(process.env.PORT, 4000),
  databaseUrl: process.env.DATABASE_URL as string,
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:4200')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  // مفيش قيمة افتراضية: التوكن الغلط أو الغياب معناه 401، مش توكن معروف من الريبو
  adminToken: process.env.ADMIN_TOKEN ?? '',
  siteUrl: (process.env.SITE_URL ?? 'http://localhost:4200').replace(/\/$/, ''),

  cron: {
    enabled: (process.env.CRON_ENABLED ?? 'true') === 'true',
    schedule: process.env.INGESTION_CRON ?? '0 */3 * * *',
  },

  // مدة صلاحية الإعلان بالأيام من آخر مرة شوفناه فيها في المصدر (lastSeenAt).
  // نفس المتغير اللي الواجهة بتقراه لـ validThrough في JobPosting.
  jobTtlDays: num(process.env.JOB_TTL_DAYS, 14),

  ingest: {
    // السحب المجدول (Netlify) بيشتغل دفعات محدودة: سقف وقت وسقف عدد وظائف
    // في التشغيل الواحد، وبيسجّل مكان ما وقف عشان اللي بعده يكمّل.
    batchMs: num(process.env.INGEST_BATCH_MS, 20_000),
    batchJobs: num(process.env.INGEST_BATCH_JOBS, 400),
    // مدة القفل اللي بيمنع تشغيلين سحب في نفس الوقت. لو العملية ماتت وهي ماسكة
    // القفل، بينتهي لوحده بعد المدة دي.
    leaseMinutes: num(process.env.INGEST_LEASE_MINUTES, 20),
  },

  /**
   * إرسال الإيميل. مفيش مزوّد متظبّط = مفيش إرسال خالص، والكود بيقول ده صريح
   * بدل ما يدّعي إنه بعت. المزوّد لازم يكون حساب باسم الموقع نفسه، مش حساب شخصي.
   */
  mail: {
    provider: (process.env.MAIL_PROVIDER ?? 'none').trim().toLowerCase(),
    apiKey: process.env.MAIL_API_KEY ?? '',
    /** عنوان المرسل — لازم يكون على دومين متأكد منه عند المزوّد */
    from: process.env.MAIL_FROM ?? '',
    replyTo: process.env.MAIL_REPLY_TO ?? '',
    /** تجاوز عنوان الـ API — للاختبار المحلي بس */
    apiBaseUrl: (process.env.MAIL_API_BASE_URL ?? '').replace(/\/$/, ''),
    /** سقف الرسائل في اليوم — حماية من كوتة/فاتورة غير متوقعة */
    dailyLimit: num(process.env.MAIL_DAILY_LIMIT, 200),
    /**
     * SMTP — الافتراضيات على Gmail، لأنه بيوصل inbox من غير دومين متأكد
     * (باسورد التطبيق بيتعمل من myaccount.google.com/apppasswords).
     */
    smtp: {
      host: process.env.MAIL_SMTP_HOST ?? 'smtp.gmail.com',
      port: num(process.env.MAIL_SMTP_PORT, 587),
      user: process.env.MAIL_SMTP_USER ?? '',
      password: process.env.MAIL_SMTP_PASSWORD ?? '',
    },
  },

  alerts: {
    /** أصل روابط التأكيد وإلغاء الاشتراك — لازم يكون عنوان عام يوصل للـ API */
    publicBaseUrl: (
      process.env.API_PUBLIC_URL ??
      process.env.SITE_URL ??
      'http://localhost:4000'
    ).replace(/\/$/, ''),
    /** الملخص اليومي */
    digestEnabled: (process.env.ALERT_DIGEST_ENABLED ?? 'true') === 'true',
    digestCron: process.env.ALERT_DIGEST_CRON ?? '0 7 * * *',
    digestTz: process.env.ALERT_DIGEST_TZ ?? 'Africa/Cairo',
    /** أقصى عدد تنبيهات للإيميل الواحد */
    maxPerEmail: num(process.env.ALERT_MAX_PER_EMAIL, 5),
    /** أقصى عدد وظائف في الرسالة الواحدة */
    maxJobsPerDigest: num(process.env.ALERT_MAX_JOBS, 8),
  },

  adzuna: {
    appId: process.env.ADZUNA_APP_ID ?? '',
    appKey: process.env.ADZUNA_APP_KEY ?? '',
    country: process.env.ADZUNA_COUNTRY ?? 'gb',
    query: process.env.ADZUNA_QUERY ?? '',
    pages: num(process.env.ADZUNA_PAGES, 2),
    results: num(process.env.ADZUNA_RESULTS, 50),
  },

  jooble: {
    apiKey: process.env.JOOBLE_API_KEY ?? '',
    keywords: process.env.JOOBLE_KEYWORDS ?? '',
    // قائمة دول مفصولة بفاصلة — كل دولة بتتجاب لوحدها (Jooble بيقبل دولة واحدة لكل طلب)
    locations: (process.env.JOOBLE_LOCATIONS ?? process.env.JOOBLE_LOCATION ?? 'Egypt')
      .split(',')
      .map((location) => location.trim())
      .filter(Boolean),
    // عدد الصفحات لكل دولة (كل صفحة ٣٠ وظيفة). السقف بيتظبط من JOOBLE_PAGES،
    // وبنقف برضه عند اللي Jooble بيقول إنه متاح فعلًا للدولة.
    pages: Math.max(1, Math.min(40, num(process.env.JOOBLE_PAGES, 12))),
    delayMs: Math.max(0, Math.min(3000, num(process.env.JOOBLE_DELAY_MS, 350))),
    // مفاتيح المواقع الإقليمية (كل مفتاح بيشتغل على دومينه بس)
    regions: {
      eg: process.env.JOOBLE_EG_KEY ?? '',
      sa: process.env.JOOBLE_SA_KEY ?? '',
      ae: process.env.JOOBLE_AE_KEY ?? '',
      kw: process.env.JOOBLE_KW_KEY ?? '',
      qa: process.env.JOOBLE_QA_KEY ?? '',
      bh: process.env.JOOBLE_BH_KEY ?? '',
    },
  },

  jsearch: {
    rapidApiKey: process.env.RAPIDAPI_KEY ?? '',
    host: process.env.RAPIDAPI_HOST ?? 'jsearch.p.rapidapi.com',
    // المصفوفة (دور × دولة) في config/jsearch.json — دي مسارات وتجاوزات اختيارية
    configFile: process.env.JSEARCH_CONFIG_FILE ?? '',
    stateFile: process.env.JSEARCH_STATE_FILE ?? '',
    // تجاوز الأدوار/الدول من غير ما تلمس الملف: قيم مفصولة بفاصلة
    roles: list(process.env.JSEARCH_ROLES),
    countries: list(process.env.JSEARCH_COUNTRIES).map((code) => code.toLowerCase()),
    pages: num(process.env.JSEARCH_PAGES, 1),
    datePosted: process.env.JSEARCH_DATE_POSTED ?? 'month',
    // فاصل بين الطلبات + حدود الكوتة (الطلبات) لكل تشغيل/يوم/شهر
    minIntervalMs: num(process.env.JSEARCH_MIN_INTERVAL_MS, 1200),
    maxRequestsPerRun: num(process.env.JSEARCH_MAX_REQUESTS_PER_RUN, 15),
    dailyBudget: num(process.env.JSEARCH_DAILY_BUDGET, 30),
    monthlyBudget: num(process.env.JSEARCH_MONTHLY_BUDGET, 200),
  },
};

export type AppEnv = typeof env;
