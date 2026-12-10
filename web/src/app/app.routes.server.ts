import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Server mode (مش Prerender) لأن صفحات الوظائف ديناميكية وبتتغير كل ساعات.
 * كل طلب بيترندر على السيرفر بـ HTML كامل → محتوى مفهرس + أول تحميل سريع.
 */
export const serverRoutes: ServerRoute[] = [
  {
    path: '**',
    renderMode: RenderMode.Server,
  },
];
