/**
 * الملخص اليومي لتنبيهات الإيميل — بيشتغل على Netlify كـ Scheduled Function.
 *
 * ليه هنا مش في الـ API؟ نفس سبب السحب المجدول: الـ cron اللي جوه عملية Node
 * (node-cron) مش بيضرب في فنكشن سيرفرلس، وكمان نقطة دخول Netlify Server
 * (netlify/server/index.mjs) بتشغّل createApp() بس ومش بتشغّل الـ scheduler
 * خالص. فلو استنينا على الـ cron الداخلي، الملخص كان هيبقى مضبوط على الورق
 * ومش بيتبعت ولا مرة.
 *
 * الفنكشن دي مش بتبعت بنفسها: الإرسال محتاج Prisma وقاعدة البيانات وطبقة
 * التنبيهات، وكل ده عايش في الـ API. اللي بيحصل هنا: طلب واحد لـ
 * POST /api/admin/alerts/send، وهو نفس المسار اللي بيتنادى يدويًا.
 *
 * التوقيت: ٠٥:٠٠ UTC = ٠٧:٠٠ بتوقيت القاهرة، وده نفس افتراضي ALERT_DIGEST_CRON
 * (0 7 * * *) مع ALERT_DIGEST_TZ=Africa/Cairo في الـ API.
 *
 * متغيرات البيئة المطلوبة في Netlify:
 *   ADMIN_TOKEN     نفس التوكن اللي في الـ API (إلزامي)
 *   ALERTS_API_URL  اختياري — لو الـ API على دومين تاني. لو مش موجود بنستخدم
 *                   process.env.URL اللي Netlify بيحطه للسايت نفسه.
 */
const SCHEDULE = '0 5 * * *';

const REQUEST_TIMEOUT_MS = 27_000;

export default async (request) => {
  const nextRun = await request
    .json()
    .then((body) => body?.next_run ?? null)
    .catch(() => null);

  const base = (process.env.ALERTS_API_URL || process.env.API_URL || process.env.URL || '').replace(
    /\/+$/,
    '',
  );
  const token = process.env.ADMIN_TOKEN || '';

  if (!base || !token) {
    console.error(
      '[alerts-digest-scheduled] ناقص إعداد: لازم ALERTS_API_URL (أو API_URL/URL) و ADMIN_TOKEN في متغيرات بيئة Netlify',
    );
    return;
  }

  console.log(`[alerts-digest-scheduled] بدء الملخص — next_run=${nextRun ?? 'unknown'} → ${base}`);

  try {
    const response = await fetch(`${base}/api/admin/alerts/send`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-admin-token': token,
      },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const body = await response.text();

    if (response.status === 503) {
      // مش عطل: مزوّد الإرسال مش متظبّط، والـ API بيقولها صريح بدل ما يدّعي إنه بعت
      console.warn(`[alerts-digest-scheduled] الإرسال مش متظبّط: ${body.slice(0, 500)}`);
      return;
    }

    if (!response.ok) {
      console.error(`[alerts-digest-scheduled] فشل بـ HTTP ${response.status}: ${body.slice(0, 500)}`);
      return;
    }

    const summary = safeParse(body)?.data;
    if (!summary) {
      console.log(`[alerts-digest-scheduled] تم — ${body.slice(0, 500)}`);
      return;
    }

    console.log(
      `[alerts-digest-scheduled] تم — اتراجع ${summary.checked} تنبيه، اتبعت ${summary.sent}، ` +
        `اتخطى ${summary.skipped}، فشل ${summary.failed}`,
    );
    for (const entry of summary.entries ?? []) {
      if (!entry.sent && entry.reason !== 'no_new_jobs') {
        console.warn(`  ${entry.email}: ${entry.reason} (${entry.matched} وظيفة)`);
      }
    }
  } catch (error) {
    // التايم أوت مش كارثة: الإرسال بيكمّل على السيرفر، والتشغيل الجاي بيبعت الجديد
    console.warn(
      `[alerts-digest-scheduled] الطلب مقفلش في الوقت (${error?.name ?? 'error'}): ${error?.message ?? error} — ` +
        'الإرسال بيكمّل على السيرفر',
    );
  }
};

function safeParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// الجدول لازم يكون نص ثابت هنا: Netlify بيقرأ config.schedule بتحليل
// الستاتيك وقت النشر، ومش بيدوّر على قيمة متغيّر — لو حطّينا SCHEDULE
// الفنكشن بتتنشر من غير جدول (schedule: null) والـ cron مش بيضرب خالص.
export const config = {
  schedule: '0 5 * * *',
};
