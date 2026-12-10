import { inject, RESPONSE_INIT } from '@angular/core';

/**
 * بيحدد HTTP status للرد وقت الـ SSR (مثال: 404 للصفحات غير الموجودة).
 * في المتصفح مفيش RESPONSE_INIT، فالاستدعاء بيتجاهَل بهدوء.
 * لازم تتستدعى في injection context (constructor مثلًا).
 */
export function setResponseStatus(status: number): void {
  const init = inject(RESPONSE_INIT, { optional: true });
  if (init) init.status = status;
}

/**
 * نسخة آمنة للاستخدام جوه `effect()` — بتلتقط RESPONSE_INIT مرة واحدة
 * في الـ injection context وبعدها ترجّع دالة عادية.
 */
export function responseStatusSetter(): (status: number) => void {
  const init = inject(RESPONSE_INIT, { optional: true });
  return (status: number) => {
    if (init) init.status = status;
  };
}
