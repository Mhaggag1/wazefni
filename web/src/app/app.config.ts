import { provideHttpClient, withFetch } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideClientHydration, withHttpTransferCacheOptions } from '@angular/platform-browser';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
} from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withFetch()),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({
        scrollPositionRestoration: 'top',
        anchorScrolling: 'enabled',
      }),
    ),
    // ردود الـ API اللي اتجابت وقت البيلد بتتنقل للمتصفح، فالـ resolver مبيعيدش الطلب.
    // من غير كده الصفحة المترندرة كانت بتتبدّل بـ"الوظيفة غير موجودة" لو الطلب فشل.
    provideClientHydration(withHttpTransferCacheOptions({ includePostRequests: false })),
  ],
};
