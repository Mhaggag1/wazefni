import 'dotenv/config';

function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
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
  adminToken: process.env.ADMIN_TOKEN ?? 'dev-admin-token',
  siteUrl: (process.env.SITE_URL ?? 'http://localhost:4200').replace(/\/$/, ''),

  cron: {
    enabled: (process.env.CRON_ENABLED ?? 'true') === 'true',
    schedule: process.env.INGESTION_CRON ?? '0 */3 * * *',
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
    pages: num(process.env.JOOBLE_PAGES, 2),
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
    query: process.env.JSEARCH_QUERY ?? 'software developer in Egypt',
    country: process.env.JSEARCH_COUNTRY ?? 'eg',
    pages: num(process.env.JSEARCH_PAGES, 2),
  },
};

export type AppEnv = typeof env;
