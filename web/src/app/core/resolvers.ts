import { HttpErrorResponse } from '@angular/common/http';
import { inject, makeStateKey, TransferState } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { ApiService } from './api.service';
import {
  Article,
  CityCount,
  CityPage,
  ComboPage,
  CompanyPage,
  CompanySummary,
  HomeData,
  JobDetail,
  JobListResponse,
} from './models';
import { NICHE_PAGES, NicheDef } from './niches';

/**
 * Resolvers: البيانات بتتحمّل قبل عرض الصفحة.
 * مهم جدًا للـ SSR — الصفحة بتتبعت لجوجل وفيها المحتوى مش "loading".
 */
export const jobsResolver: ResolveFn<JobListResponse | null> = (route) => {
  const api = inject(ApiService);
  const categoryFromPath = route.paramMap.get('slug');
  const query = route.queryParamMap;

  const params: Record<string, string | number> = {};
  const passthrough = ['q', 'city', 'type', 'skill', 'sort', 'page', 'salaryMin', 'postedWithin', 'remoteRegion'];
  for (const key of passthrough) {
    const value = query.get(key);
    if (value) params[key] = value;
  }

  const category = categoryFromPath ?? query.get('category');
  if (category) params['category'] = category;
  if (query.get('remote') === 'true') params['remote'] = 'true';

  return api.getJobs(params).pipe(catchError(() => of(null)));
};

export const jobResolver: ResolveFn<JobDetail | null | undefined> = (route) => {
  const api = inject(ApiService);
  const state = inject(TransferState);
  const slug = route.paramMap.get('slug');
  if (!slug) return of(null);

  // نسخة الوظيفة اللي اتجابت وقت البيلد بتتحفظ مع الصفحة، فلو الطلب في
  // المتصفح فشل أو عدّى وقته، بنعرض نفس البيانات اللي الزائر شايفها أصلًا
  // (واللي فيها رابط التقديم) بدل ما نقول له إن الإعلان اتشال.
  const key = makeStateKey<JobDetail>(`job-detail:${slug}`);

  return api.getJob(slug).pipe(
    map((job) => {
      state.set(key, job);
      return job;
    }),
    catchError((error: unknown) => {
      // 404 بس معناها إن الإعلان مش موجود فعلًا.
      if (error instanceof HttpErrorResponse && error.status === 404) return of(null);
      // فشل مؤقت: البيانات المترندرة لو موجودة، وإلا حالة خطأ فيها زر تحديث.
      return of(state.get(key, undefined));
    }),
  );
};

export const articlesResolver: ResolveFn<HomeData['articles'] | null> = () => {
  const api = inject(ApiService);
  return api.getArticles().pipe(catchError(() => of(null)));
};

export const articleResolver: ResolveFn<Article | null> = (route) => {
  const api = inject(ApiService);
  const slug = route.paramMap.get('slug');
  if (!slug) return of(null);
  return api.getArticle(slug).pipe(catchError(() => of(null)));
};

export const homeResolver: ResolveFn<HomeData | null> = () => {
  const api = inject(ApiService);
  const emptyList = api.emptyList();

  return forkJoin({
    stats: api.getStats().pipe(catchError(() => of(null))),
    latest: api.getJobs({ sort: 'latest', limit: 6 }).pipe(catchError(() => of(emptyList))),
    categories: api.getCategories().pipe(catchError(() => of([]))),
    articles: api.getArticles().pipe(catchError(() => of([]))),
  }).pipe(
    map(({ stats, latest, categories, articles }) => ({
      stats:
        stats ??
        ({
          jobs: latest.meta.total,
          companies: 0,
          remote: 0,
          withSalary: 0,
          newToday: 0,
          categories: categories.length,
          sources: [],
        } satisfies HomeData['stats']),
      latest,
      categories,
      articles,
    })),
    catchError(() => of(null)),
  );
};

export const citiesResolver: ResolveFn<CityCount[]> = () => {
  const api = inject(ApiService);
  return api.getCities().pipe(catchError(() => of([])));
};

export const cityResolver: ResolveFn<CityPage | null> = (route) => {
  const api = inject(ApiService);
  const slug = route.paramMap.get('slug');
  if (!slug) return of(null);
  return api.getCity(slug).pipe(catchError(() => of(null)));
};

export const comboResolver: ResolveFn<ComboPage | null> = (route) => {
  const api = inject(ApiService);
  const specialty = route.paramMap.get('specialty');
  const city = route.paramMap.get('city');
  if (!specialty || !city) return of(null);
  // 404 من الـ API معناها التركيبة دي مالهاش وظايف — الصفحة بتعرض حالة فاضية
  return api.getCombo(specialty, city).pipe(catchError(() => of(null)));
};

export const companiesResolver: ResolveFn<CompanySummary[]> = () => {
  const api = inject(ApiService);
  return api.getCompanies().pipe(catchError(() => of([])));
};

export const companyResolver: ResolveFn<CompanyPage | null> = (route) => {
  const api = inject(ApiService);
  const slug = route.paramMap.get('slug');
  if (!slug) return of(null);
  return api.getCompany(slug).pipe(catchError(() => of(null)));
};

export interface NicheRouteData {
  page: NicheDef;
  allNiches: NicheDef[];
  list: JobListResponse | null;
}

export const nicheResolver: ResolveFn<NicheRouteData> = (route) => {
  const api = inject(ApiService);
  const slug = route.paramMap.get('slug');
  const page = NICHE_PAGES.find((item) => item.slug === slug) ?? NICHE_PAGES[0];

  return api.getJobs(page.query).pipe(
    map((list) => ({ page, allNiches: NICHE_PAGES, list })),
    catchError(() => of({ page, allNiches: NICHE_PAGES, list: null })),
  );
};
