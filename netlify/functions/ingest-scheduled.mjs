/**
 * السحب المجدول — بيشتغل على Netlify كـ Scheduled Function.
 *
 * ليه هنا مش في الـ API؟ لأن الـ cron اللي جوه عملية Node (node-cron) مش
 * بيشتغل في فنكشن سيرفرلس: العملية بتقف بعد كل طلب، فمفيش حاجة "مستنية" معاد.
 * Netlify بيضرب الفنكشن دي كل ١٥ دقيقة، وهي بتنده الـ API اللي بيعمل
 * السحب الفعلي.
 *
 * الفنكشن دي مش بتسحب بنفسها: السحب محتاج Prisma والداتابيز وطبقة المصادر،
 * وكل ده عايش في الـ API. اللي بيحصل هنا: طلب واحد لـ
 * POST /api/admin/ingest بالوضع "batch" — دفعة محدودة بالوقت والعدد، وبتسجّل
 * مكانها في الداتابيز، والتشغيل اللي بعده بيكمّل من نفس النقطة.
 *
 * مهم: فنكشن Netlify المجدولة ليها سقف ٣٠ ثانية تنفيذ. عشان كده سقف الدفعة
 * على السيرفر (INGEST_BATCH_MS، افتراضي ٢٠ ثانية) لازم يفضل تحت السقف ده.
 *
 * متغيرات البيئة المطلوبة في Netlify:
 *   ADMIN_TOKEN     نفس التوكن اللي في الـ API (إلزامي)
 *   INGEST_API_URL  اختياري — لو الـ API على دومين تاني. لو مش موجود بنستخدم
 *                   process.env.URL اللي Netlify بيحطه للسايت نفسه.
 *
 * ليه كل ١٥ دقيقة مش مرة في اليوم؟ الدفعة الواحدة بتخلّص INGEST_BATCH_JOBS
 * (٤٠٠ وظيفة) في حدود ٢٠ ثانية، والدورة الكاملة بتحتاج تمر على كل اللي
 * المصادر بترجعه — ١٩٠٠ وظيفة من الـ ATS لوحدها، وأكتر بكتير مع Jooble.
 * بتشغيل يومي واحد (٤٠٠ وظيفة في اليوم) الدورة كانت بتاخد أسبوعين وأكتر،
 * وده أطول من JOB_TTL_DAYS (١٤ يوم) اللي الموقع بيخفي بعده الإعلان اللي
 * مش اتشاف — يعني الوظايف كانت بتختفي قبل ما السحب يرجع يشوفها.
 * ١٥ دقيقة = ٩٦ دفعة في اليوم، فالدورة بتخلص في ساعات.
 */
const SCHEDULE = '*/15 * * * *';

const REQUEST_TIMEOUT_MS = 27_000;

export default async (request) => {
  const nextRun = await request
    .json()
    .then((body) => body?.next_run ?? null)
    .catch(() => null);

  const base = (process.env.INGEST_API_URL || process.env.API_URL || process.env.URL || '').replace(
    /\/+$/,
    '',
  );
  const token = process.env.ADMIN_TOKEN || '';

  if (!base || !token) {
    console.error(
      '[ingest-scheduled] ناقص إعداد: لازم INGEST_API_URL (أو API_URL/URL) و ADMIN_TOKEN في متغيرات بيئة Netlify',
    );
    return;
  }

  console.log(`[ingest-scheduled] بدء السحب — next_run=${nextRun ?? 'unknown'} → ${base}`);

  try {
    const response = await fetch(`${base}/api/admin/ingest`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-admin-token': token,
      },
      body: JSON.stringify({ mode: 'batch' }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const body = await response.text();

    if (response.status === 409) {
      // مش خطأ: فيه سحب تاني شغال، والدفعة دي بتتخطى بأمان
      console.log('[ingest-scheduled] فيه سحب تاني شغال دلوقتي — التشغيل ده اتخطى');
      return;
    }

    if (!response.ok) {
      console.error(`[ingest-scheduled] فشل بـ HTTP ${response.status}: ${body.slice(0, 500)}`);
      return;
    }

    const summary = safeParse(body)?.data;
    if (!summary) {
      console.log(`[ingest-scheduled] تم — ${body.slice(0, 500)}`);
      return;
    }

    console.log(
      `[ingest-scheduled] تم في ${summary.durationMs}ms — ${summary.processed} وظيفة، ` +
        (summary.cycleCompleted
          ? 'الدورة خلصت'
          : `وقفنا عند المصدر #${summary.cursor?.source} وظيفة #${summary.cursor?.job}`),
    );
    for (const row of summary.results ?? []) {
      console.log(
        `  ${row.source}: ${row.status} — fetched ${row.fetched}, +${row.created} new, ` +
          `~${row.updated} updated, ${row.duplicates} dup, ${row.errors} err`,
      );
    }
  } catch (error) {
    // التايم أوت مش كارثة: السحب بيكمّل على السيرفر، والتشغيل الجاي بيلاقي القفل
    console.warn(
      `[ingest-scheduled] الطلب مقفلش في الوقت (${error?.name ?? 'error'}): ${error?.message ?? error} — ` +
        'السحب بيكمّل على السيرفر',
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
  schedule: '*/15 * * * *',
};
