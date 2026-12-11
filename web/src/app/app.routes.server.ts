import { RenderMode, ServerRoute } from '@angular/ssr';
import { readEnv, stripTrailingSlash } from './core/runtime-env';

/**
 * كل الصفحات بتترندر وقت البيلد وتطلع HTML ثابت.
 *
 * ليه مش SSR وقت الطلب؟ Netlify Edge Functions عندها 50 ملّي ثانية CPU لكل طلب
 * (https://docs.netlify.com/build/edge-functions/limits/)، ورندر صفحة وظيفة عندنا
 * بياخد ~46ms CPU على جهاز سريع. يعني أول كراولة من جوجل هتعدّي الحد.
 * الرندر وقت البيلد مش بيكلّف CPU وقت الطلب خالص، وجودل بياخد HTML ثابت.
 *
 * قائمة الصفحات بتيجي من /sitemap.xml بتاع الـ API نفسه، فمفيش قائمة مكرّرة هنا.
 */

/** صفحات مفيش فيها باراميتر. */
const STATIC_ROUTES = [
  '',
  'jobs',
  'cities',
  'companies',
  'articles',
  'alerts',
  'post-a-job',
  'saved',
  'how-we-collect',
  'about',
  'privacy',
  'terms',
  'contact',
];

/** أقصى عدد صفحات وظايف في البيلد الواحد، عشان وقت البيلد يفضل معقول. */
const MAX_JOB_PAGES = Number(readEnv('PRERENDER_MAX_JOBS') ?? 4000);

let sitemapCache: Promise<string[]> | null = null;

function parseLocs(xml: string): string[] {
  const paths: string[] = [];
  for (const match of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    try {
      paths.push(new URL(match[1].trim()).pathname.replace(/\/+$/, '') || '/');
    } catch {
      // لينك مش سليم — بنتجاهله
    }
  }
  return paths;
}

/**
 * مسارات الموقع من الـ sitemap. بنستدعيها مرة واحدة لكل بيلد.
 * لو الـ API مش متاح بنرجّع قائمة فاضية وأقل صفحات بتترندر، والباقي بيتخدم
 * من غير HTML ثابت — البيلد ميفشلش عشان مشكلة مؤقتة في الـ API.
 */
async function sitemapPaths(): Promise<string[]> {
  if (!sitemapCache) {
    sitemapCache = (async () => {
      const api = readEnv('API_URL');
      if (!api) {
        // فشل صريح بدل تحذير: بيلد أخضر بيطلع من غير صفحات وظايف أسوأ من بيلد فاشل.
        throw new Error(
          '[prerender] API_URL مش متظبّط — مفيش قائمة صفحات من الـ sitemap. ' +
            'ظبّطه في إعدادات البيلد قبل ما تكمّل.',
        );
      }
      const url = `${stripTrailingSlash(api)}/sitemap.xml`;
      try {
        const response = await fetch(url, { headers: { accept: 'application/xml' } });
        if (!response.ok) {
          throw new Error(`[prerender] sitemap رد بـ ${response.status} — مش هنقدر نبني صفحات الوظايف`);
        }
        const paths = parseLocs(await response.text());
        console.log(`[prerender] ${paths.length} مسار من الـ sitemap`);
        return paths;
      } catch (error) {
        throw new Error(`[prerender] فشل قراءة الـ sitemap: ${(error as Error).message}`);
      }
    })();
  }
  return sitemapCache;
}

/**
 * مسار صفحات "تخصص في مدينة": /وظائف/محاسبة-ومالية/المنصورة
 *
 * الـ sitemap بيطلع الروابط مُرمّزة (نسبة عشان XML)، فبنفك الترميز هنا عشان
 * الـ router يبني المسار بنفس الشكل اللي بيتخدم بيه.
 */
const COMBO_PREFIX = '/وظائف/';

function comboParams() {
  return async (): Promise<Array<Record<string, string>>> => {
    const combos: Array<Record<string, string>> = [];
    for (const path of await sitemapPaths()) {
      const decoded = safeDecode(path);
      if (!decoded.startsWith(COMBO_PREFIX)) continue;
      const [specialty, city] = decoded.slice(COMBO_PREFIX.length).split('/');
      if (!specialty || !city) continue;
      combos.push({ specialty, city });
    }
    return combos;
  };
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** باراميترز مسار زي /jobs/:slug مبنيّة على مسارات الـ sitemap. */
function slugParams(prefix: string, limit = Infinity) {
  return async (): Promise<Array<Record<string, string>>> => {
    const needle = `/${prefix}/`;
    const slugs = (await sitemapPaths())
      .filter((path) => path.startsWith(needle) && path.length > needle.length)
      .map((path) => decodeURIComponent(path.slice(needle.length)))
      .filter((slug) => slug.length > 0 && !slug.includes('/'));
    return slugs.slice(0, limit).map((slug) => ({ slug }));
  };
}

export const serverRoutes: ServerRoute[] = [
  ...STATIC_ROUTES.map<ServerRoute>((path) => ({ path, renderMode: RenderMode.Prerender })),
  {
    path: 'jobs/:slug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: slugParams('jobs', MAX_JOB_PAGES),
  },
  { path: 'category/:slug', renderMode: RenderMode.Prerender, getPrerenderParams: slugParams('category') },
  { path: 'city/:slug', renderMode: RenderMode.Prerender, getPrerenderParams: slugParams('city') },
  { path: 'company/:slug', renderMode: RenderMode.Prerender, getPrerenderParams: slugParams('company') },
  {
    // صفحات تخصص×مدينة — اللي في الـ sitemap بس (يعني اللي فيها وظايف فعلًا)
    path: 'وظائف/:specialty/:city',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: comboParams(),
  },
  { path: 'niche/:slug', renderMode: RenderMode.Prerender, getPrerenderParams: slugParams('niche') },
  { path: 'articles/:slug', renderMode: RenderMode.Prerender, getPrerenderParams: slugParams('articles') },
  // لوحة التحكم: في المتصفح بس — مفيش HTML مترندر في البيلد، عشان ماتبقى ملف
  // ثابت متاح للعامة ومعاه أي بيانات.
  { path: 'admin', renderMode: RenderMode.Client },
  // أي مسار تاني (وظيفة جديدة لسه ماترندرت، أو صفحة مش موجودة) بيترندر في المتصفح.
  { path: '**', renderMode: RenderMode.Client },
];
