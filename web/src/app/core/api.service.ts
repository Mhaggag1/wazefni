import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, REQUEST, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';
import { readEnv, stripTrailingSlash } from './runtime-env';
import {
  AdminStats,
  Article,
  ArticleSummary,
  Category,
  CityCount,
  CityPage,
  ComboPage,
  CompanyPage,
  CompanySummary,
  JobCard,
  JobDetail,
  JobListResponse,
  SkillCount,
  Stats,
} from './models';

type QueryValue = string | number | boolean | null | undefined;

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly request = inject(REQUEST, { optional: true });
  private readonly base = this.resolveBase();
  /** بنشتغل على السيرفر (بيلد/SSR) ولا في المتصفح؟ */
  private readonly serverSide = !!this.request || !!readEnv('API_URL');

  /**
   * في المتصفح بنستخدم environment.apiUrl زي ما هو (نسبي في الإنتاج → نفس الدومين).
   * في الـ SSR مفيش origin، فبنحوّل المسار النسبي لعنوان مطلق باستخدام REQUEST.
   */
  private resolveBase(): string {
    const base = environment.apiUrl;
    if (!base.startsWith('/')) return stripTrailingSlash(base);

    // وقت البيلد (prerender) أو الـ SSR: عنوان الـ API من متغيّر البيئة لو موجود،
    // عشان النداء يروح للـ API على طول بدل ما يلف على أصل الموقع.
    const fromEnv = readEnv('API_URL');
    if (fromEnv) return stripTrailingSlash(fromEnv) + stripTrailingSlash(base);

    if (!this.request) return stripTrailingSlash(base);
    const origin = new URL(this.request.url).origin;
    return new URL(base, origin).toString().replace(/\/$/, '');
  }

  getJobs(params: Record<string, QueryValue> = {}): Observable<JobListResponse> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value === null || value === undefined || value === '') continue;
      httpParams = httpParams.set(key, String(value));
    }
    return this.http.get<JobListResponse>(`${this.base}/jobs`, { params: httpParams });
  }

  getJob(slug: string): Observable<JobDetail> {
    return this.http
      .get<{ data: JobDetail }>(`${this.base}/jobs/${encodeURIComponent(slug)}`, {
        // وقت البيلد/الـ SSR: بلاش العدّاد يحسبها مشاهدة
        headers: this.serverSide ? { 'x-wazefni-prerender': '1' } : {},
      })
      .pipe(map((response) => response.data));
  }

  getCategories(): Observable<Category[]> {
    return this.http
      .get<{ data: Category[] }>(`${this.base}/categories`)
      .pipe(map((response) => response.data));
  }

  getCities(): Observable<CityCount[]> {
    return this.http
      .get<{ data: CityCount[] }>(`${this.base}/cities`)
      .pipe(map((response) => response.data));
  }

  getCity(slug: string): Observable<CityPage> {
    return this.http
      .get<{ data: CityPage }>(`${this.base}/cities/${encodeURIComponent(slug)}`)
      .pipe(map((response) => response.data));
  }

  /** صفحة تخصص×مدينة — الأجزاء العربية من المسار زي ما هي */
  getCombo(specialty: string, city: string): Observable<ComboPage> {
    return this.http
      .get<{ data: ComboPage }>(
        `${this.base}/combos/${encodeURIComponent(specialty)}/${encodeURIComponent(city)}`,
      )
      .pipe(map((response) => response.data));
  }

  getCompanies(): Observable<CompanySummary[]> {
    return this.http
      .get<{ data: CompanySummary[] }>(`${this.base}/companies`)
      .pipe(map((response) => response.data));
  }

  getCompany(slug: string): Observable<CompanyPage> {
    return this.http
      .get<{ data: CompanyPage }>(`${this.base}/companies/${encodeURIComponent(slug)}`)
      .pipe(map((response) => response.data));
  }

  /** التنبيهات مفعّلة ولا لسه؟ (بيحدد نعرض فورم التسجيل ولا لأ) */
  getAlertsStatus(): Observable<{ enabled: boolean; provider: string }> {
    return this.http
      .get<{ data: { enabled: boolean; provider: string } }>(`${this.base}/alerts/status`)
      .pipe(map((response) => response.data));
  }

  createAlert(payload: Record<string, unknown>): Observable<{ state: string; id: string }> {
    return this.http
      .post<{ data: { state: string; id: string } }>(`${this.base}/alerts`, payload)
      .pipe(map((response) => response.data));
  }

  /**
   * رابط POST بتاع فورم التنبيه — بيشتغل كمان من غير جافاسكريبت.
   *
   * مقصود إنه يفضل نسبي في الإنتاج (/api/alerts): الصفحة المترندرة بتخدم من
   * دومين الموقع، والـ /api بيتحوّل للـ API من إعدادات السايت. لو استخدمنا
   * عنوان الـ API المطلق وقت البيلد كان الفورم قفز بدومين تاني.
   */
  alertsActionUrl(): string {
    return `${environment.apiUrl}/alerts`;
  }

  /** لوحة التحكم — التوكن بيتبعت في الهيدر، مش في الـ URL */
  getAdminStats(token: string): Observable<AdminStats> {
    return this.http
      .get<{ data: AdminStats }>(`${this.base}/admin/stats`, {
        headers: { 'x-admin-token': token },
      })
      .pipe(map((response) => response.data));
  }

  createSubmission(payload: Record<string, unknown>): Observable<{ id: string }> {
    return this.http
      .post<{ data: { id: string } }>(`${this.base}/submissions`, payload)
      .pipe(map((response) => response.data));
  }

  getSkills(): Observable<SkillCount[]> {
    return this.http
      .get<{ data: SkillCount[] }>(`${this.base}/skills`)
      .pipe(map((response) => response.data));
  }

  getStats(): Observable<Stats> {
    return this.http.get<{ data: Stats }>(`${this.base}/stats`).pipe(map((response) => response.data));
  }

  getArticles(): Observable<ArticleSummary[]> {
    return this.http
      .get<{ data: ArticleSummary[] }>(`${this.base}/articles`)
      .pipe(map((response) => response.data));
  }

  getArticle(slug: string): Observable<Article> {
    return this.http
      .get<{ data: Article }>(`${this.base}/articles/${encodeURIComponent(slug)}`)
      .pipe(map((response) => response.data));
  }

  /** يستخدمه الـ resolver بتاع صفحة الوظائف لعرض "وظائف مشابهة" لو حصل خطأ */
  emptyList(): JobListResponse {
    return { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1, hasNext: false } };
  }
}

export type { JobCard };
