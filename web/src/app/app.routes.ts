import { Routes } from '@angular/router';
import {
  articleResolver,
  articlesResolver,
  citiesResolver,
  cityResolver,
  comboResolver,
  companiesResolver,
  companyResolver,
  homeResolver,
  jobResolver,
  jobsResolver,
  nicheResolver,
} from './core/resolvers';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'وظّفني — وظائف في مكان واحد',
    resolve: { home: homeResolver },
    loadComponent: () => import('./pages/home/home').then((m) => m.HomePage),
  },
  {
    path: 'cities',
    title: 'وظائف حسب المدينة',
    resolve: { cities: citiesResolver },
    loadComponent: () => import('./pages/cities/cities').then((m) => m.CitiesPage),
  },
  {
    path: 'city/:slug',
    title: 'وظائف مدينة',
    resolve: { city: cityResolver },
    loadComponent: () => import('./pages/city-landing/city-landing').then((m) => m.CityLandingPage),
  },
  {
    // صفحات "تخصص في مدينة" — المسار عربي لأن ده اللي بيتكتب في البحث
    path: 'وظائف/:specialty/:city',
    title: 'وظائف تخصص في مدينة',
    resolve: { combo: comboResolver },
    loadComponent: () => import('./pages/combo/combo').then((m) => m.ComboPage),
  },
  {
    path: 'niche/:slug',
    title: 'وظائف',
    resolve: { data: nicheResolver },
    loadComponent: () => import('./pages/niche/niche').then((m) => m.NichePage),
  },
  {
    path: 'companies',
    title: 'وظائف حسب الشركة',
    resolve: { companies: companiesResolver },
    loadComponent: () => import('./pages/companies/companies').then((m) => m.CompaniesPage),
  },
  {
    path: 'company/:slug',
    title: 'وظائف شركة',
    resolve: { company: companyResolver },
    loadComponent: () =>
      import('./pages/company-detail/company-detail').then((m) => m.CompanyDetailPage),
  },
  {
    path: 'alerts',
    title: 'تنبيهات الوظائف',
    loadComponent: () => import('./pages/alerts/alerts').then((m) => m.AlertsPage),
  },
  {
    path: 'post-a-job',
    title: 'انشر وظيفة',
    loadComponent: () => import('./pages/post-job/post-job').then((m) => m.PostJobPage),
  },
  {
    path: 'saved',
    title: 'وظائف محفوظة',
    loadComponent: () => import('./pages/saved/saved').then((m) => m.SavedPage),
  },
  {
    path: 'how-we-collect',
    title: 'إزاي بنجمع الوظائف',
    data: { page: 'how-we-collect' },
    loadComponent: () => import('./pages/static/static-page').then((m) => m.StaticPage),
  },
  {
    path: 'jobs',
    title: 'تصفح الوظائف',
    // الفلاتر بتغيّر الـ query params بس، فمن غير السطر ده الـ resolver مش
    // بيعيد التشغيل والقايمة بتفضل زي ما هي بعد أي فلتر.
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
    resolve: { list: jobsResolver },
    loadComponent: () => import('./pages/jobs/jobs').then((m) => m.JobsPage),
  },
  {
    path: 'jobs/:slug',
    title: 'تفاصيل الوظيفة',
    resolve: { job: jobResolver },
    loadComponent: () => import('./pages/job-detail/job-detail').then((m) => m.JobDetailPage),
  },
  {
    path: 'category/:slug',
    title: 'تصنيف وظائف',
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
    resolve: { list: jobsResolver },
    loadComponent: () => import('./pages/jobs/jobs').then((m) => m.JobsPage),
  },
  {
    path: 'articles',
    title: 'المقالات والدلائل',
    resolve: { articles: articlesResolver },
    loadComponent: () => import('./pages/articles/articles').then((m) => m.ArticlesPage),
  },
  {
    path: 'articles/:slug',
    title: 'مقال',
    resolve: { article: articleResolver },
    loadComponent: () =>
      import('./pages/article-detail/article-detail').then((m) => m.ArticleDetailPage),
  },
  {
    path: 'about',
    title: 'من نحن',
    data: { page: 'about' },
    loadComponent: () => import('./pages/static/static-page').then((m) => m.StaticPage),
  },
  {
    path: 'privacy',
    title: 'سياسة الخصوصية',
    data: { page: 'privacy' },
    loadComponent: () => import('./pages/static/static-page').then((m) => m.StaticPage),
  },
  {
    path: 'terms',
    title: 'شروط الاستخدام',
    data: { page: 'terms' },
    loadComponent: () => import('./pages/static/static-page').then((m) => m.StaticPage),
  },
  {
    path: 'contact',
    title: 'تواصل معنا',
    data: { page: 'contact' },
    loadComponent: () => import('./pages/static/static-page').then((m) => m.StaticPage),
  },
  {
    // لوحة تحكم خاصة: مفيش prerender ولا فهرسة، والبيانات جاية من الـ API بالتوكن
    path: 'admin',
    title: 'لوحة التحكم',
    loadComponent: () => import('./pages/admin/admin').then((m) => m.AdminPage),
  },
  {
    path: '**',
    title: 'الصفحة غير موجودة',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFoundPage),
  },
];
