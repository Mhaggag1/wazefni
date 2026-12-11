/**
 * قراءة متغيّرات البيئة وقت التشغيل.
 *
 * في المتصفح مفيش env خالص. على Netlify بنقرا من Netlify.env،
 * وعلى أي سيرفر Node بنقرا من process.env. الدالة بترجّع null لو مفيش قيمة
 * عشان الكود اللي بيستخدمها يقرر بنفسه يعمل إيه.
 */
export function readEnv(key: string): string | null {
  const runtime = globalThis as unknown as {
    Netlify?: { env?: { get?: (name: string) => string | undefined } };
    process?: { env?: Record<string, string | undefined> };
  };

  const fromNetlify = runtime.Netlify?.env?.get?.(key);
  if (typeof fromNetlify === 'string' && fromNetlify.trim()) return fromNetlify.trim();

  const fromProcess = runtime.process?.env?.[key];
  if (typeof fromProcess === 'string' && fromProcess.trim()) return fromProcess.trim();

  return null;
}

export function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}
