import { Routes } from '@angular/router';
import { articleResolver, articlesResolver, homeResolver, jobResolver, jobsResolver } from './core/resolvers';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'وظّفني — وظائف في مكان واحد',
    resolve: { home: homeResolver },
    loadComponent: () => import('./pages/home/home').then((m) => m.HomePage),
  },
  {
    path: 'jobs',
    title: 'تصفح الوظائف',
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
    path: '**',
    title: 'الصفحة غير موجودة',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFoundPage),
  },
];
