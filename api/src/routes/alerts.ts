import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { env } from '../env';
import { rateLimit } from '../lib/rate-limit';
import { mailConfig } from '../services/mail';
import {
  confirmAlert,
  createAlert,
  normalizeEmail,
  unsubscribeAlert,
} from '../services/alerts';

export const alertsRouter = Router();

/** طلب من فورم HTML (متصفح) ولا من كود (fetch/JSON)؟ */
function wantsHtml(req: Request): boolean {
  return (req.header('accept') ?? '').includes('text/html');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * صفحة HTML بسيطة من غير جافاسكريبت — صفحات التأكيد وإلغاء الاشتراك بتتفتح
 * من الإيميل، ومينفعش تعتمد على السكربتات.
 */
function page(title: string, body: string, status = 200): { status: number; html: string } {
  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${escapeHtml(title)} — وظّفني</title>
<style>
  body{margin:0;background:#f4f5f7;font-family:-apple-system,'Segoe UI',Tahoma,Arial,sans-serif;color:#1a1c22;}
  .wrap{max-width:560px;margin:0 auto;padding:48px 20px;}
  .card{background:#fff;border:1px solid #e3e6ec;border-radius:14px;padding:28px 24px;}
  .brand{font-size:19px;font-weight:700;margin-bottom:16px;}
  h1{font-size:20px;margin:0 0 12px;}
  p{font-size:15px;line-height:1.9;margin:0 0 14px;color:#3c4250;}
  .btn{display:inline-block;background:#0f6f5c;color:#fff;text-decoration:none;border:0;border-radius:999px;padding:12px 22px;font-weight:700;font-size:15px;cursor:pointer;font-family:inherit;}
  .muted{font-size:13px;color:#5c6270;}
  form{margin:0;}
</style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="brand">وظّفني</div>
      <h1>${escapeHtml(title)}</h1>
      ${body}
    </div>
  </div>
</body>
</html>`;
  return { status, html };
}

function sendPage(res: Response, result: { status: number; html: string }): void {
  res.status(result.status).type('text/html; charset=utf-8').send(result.html);
}

/** GET /api/alerts/status — الواجهة بتسأل: التنبيهات مفعّلة؟ */
alertsRouter.get('/alerts/status', (_req, res) => {
  const mail = mailConfig();
  res.json({ data: { enabled: mail.configured, provider: mail.provider } });
});

const alertSchema = z.object({
  email: z.string().trim().min(3).max(160),
  q: z.string().trim().max(120).optional(),
  city: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  employmentType: z.string().trim().max(40).optional(),
  remote: z.union([z.boolean(), z.literal('on'), z.literal('true'), z.literal('false')]).optional(),
});

/** POST /api/alerts — تسجيل تنبيه (بيبعت رسالة تأكيد) */
alertsRouter.post('/alerts', async (req, res) => {
  const ip = req.ip ?? 'unknown';
  const limit = rateLimit(`alert:${ip}`, 6, 60 * 60_000);
  const asHtml = wantsHtml(req);

  if (!limit.allowed) {
    res.setHeader('retry-after', String(limit.retryAfterSeconds));
    if (asHtml) {
      sendPage(
        res,
        page(
          'محاولات كتير',
          '<p>جرّبت تسجّل كذا مرة في وقت قصير. استنى شوية وجرّب تاني.</p><p class="muted"><a href="/alerts">رجوع لصفحة التنبيهات</a></p>',
          429,
        ),
      );
      return;
    }
    res.status(429).json({ error: 'too_many_requests', retryAfterSeconds: limit.retryAfterSeconds });
    return;
  }

  const parsed = alertSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    if (asHtml) {
      sendPage(res, page('بيانات ناقصة', '<p>اكتب إيميل صحيح وجرّب تاني.</p><p class="muted"><a href="/alerts">رجوع</a></p>', 400));
      return;
    }
    res.status(400).json({ error: 'invalid_body', issues: parsed.error.issues.map((issue) => issue.message) });
    return;
  }

  const data = parsed.data;
  const result = await createAlert({
    email: data.email,
    q: data.q,
    city: data.city,
    category: data.category,
    employmentType: data.employmentType,
    remote: data.remote === true || data.remote === 'on' || data.remote === 'true',
  });

  if (!result.ok) {
    const status =
      result.reason === 'mail_not_configured'
        ? 503
        : result.reason === 'too_many'
          ? 409
          : result.reason === 'send_failed'
            ? 502
            : 400;

    if (asHtml) {
      sendPage(res, page('التسجيل ماحصلش', `<p>${escapeHtml(result.message)}</p><p class="muted"><a href="/alerts">رجوع</a></p>`, status));
      return;
    }
    res.status(status).json({ error: result.reason, message: result.message });
    return;
  }

  if (asHtml) {
    const message =
      result.state === 'already_confirmed'
        ? '<p>التنبيه ده مفعّل بالفعل على الإيميل ده — مش محتاج تعمل حاجة.</p>'
        : `<p>بعتنالك رسالة تأكيد على <strong dir="ltr">${escapeHtml(normalizeEmail(data.email))}</strong>. افتحها واضغط على «أكّد التنبيه».</p><p class="muted">مش هنبعتلك أي تنبيه قبل ما تأكّد.</p>`;
    sendPage(res, page(result.state === 'already_confirmed' ? 'التنبيه مفعّل' : 'شوف إيميلك', message, 200));
    return;
  }

  res.status(202).json({ data: { state: result.state, id: result.id } });
});

/** GET /api/alerts/confirm?token=... — الرابط اللي في رسالة التأكيد */
alertsRouter.get('/alerts/confirm', async (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  const result = token ? await confirmAlert(token) : 'invalid';

  if (!wantsHtml(req) && (req.header('accept') ?? '').includes('json')) {
    res.status(result === 'invalid' ? 404 : 200).json({ data: { state: result } });
    return;
  }

  if (result === 'ok') {
    sendPage(
      res,
      page(
        'تم تأكيد التنبيه',
        `<p>تمام — التنبيه اتفعّل. أول ما ينزل وظائف جديدة تطابقه هتوصلك رسالة واحدة فيها أحدثها.</p>
         <p><a class="btn" href="${escapeHtml(env.siteUrl)}/jobs">شوف الوظائف</a></p>`,
      ),
    );
    return;
  }

  if (result === 'already') {
    sendPage(res, page('التنبيه مفعّل بالفعل', `<p>الإيميل ده متأكد قبل كده — مفيش حاجة محتاجة تعملها.</p><p><a class="btn" href="${escapeHtml(env.siteUrl)}/jobs">شوف الوظائف</a></p>`));
    return;
  }

  if (result === 'unsubscribed') {
    sendPage(res, page('التنبيه ملغي', '<p>التنبيه ده اتلغى قبل كده. لو عايز ترجّعه، سجّل من جديد من صفحة التنبيهات.</p>'));
    return;
  }

  sendPage(res, page('الرابط مش صحيح', '<p>الرابط ده مش متعرّف عليه. لو وصلتك رسالة تأكيد، جرّب تفتح الرابط منها تاني.</p>', 404));
});

/** POST /api/alerts/confirm — نفس التأكيد من كود */
alertsRouter.post('/alerts/confirm', async (req, res) => {
  const token = typeof req.body?.token === 'string' ? req.body.token : String(req.query.token ?? '');
  const result = token ? await confirmAlert(token) : 'invalid';
  res.status(result === 'invalid' ? 404 : 200).json({ data: { state: result } });
});

/**
 * GET /api/alerts/unsubscribe?token=...
 *
 * مابيلغيش الاشتراك بنفسه — بيوري زرار. السبب: بعض برامج الإيميل والفحوصات
 * بتفتح اللينكات لوحدها، ولو الفتح بيلغي الاشتراك كان الناس هتتشال من غير ما تطلب.
 */
alertsRouter.get('/alerts/unsubscribe', async (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  const alert = token
    ? await prisma.jobAlert.findUnique({
        where: { token },
        select: { id: true, email: true, status: true },
      })
    : null;

  if (!alert) {
    sendPage(res, page('الرابط مش صحيح', '<p>الرابط ده مش متعرّف عليه.</p>', 404));
    return;
  }

  if (alert.status === 'unsubscribed') {
    sendPage(res, page('التنبيه ملغي بالفعل', '<p>مفيش رسائل هتوصلك على الإيميل ده من التنبيه ده.</p>'));
    return;
  }

  sendPage(
    res,
    page(
      'إلغاء الاشتراك',
      `<p>هنوقف تنبيهات الوظائف على <strong dir="ltr">${escapeHtml(alert.email)}</strong>.</p>
       <form method="post" action="/api/alerts/unsubscribe">
         <input type="hidden" name="token" value="${escapeHtml(token)}">
         <button class="btn" type="submit">أكّد إلغاء الاشتراك</button>
       </form>
       <p class="muted" style="margin-top:14px;">لو غيّرت رأيك، تقدر تسجّل تنبيه جديد في أي وقت.</p>`,
    ),
  );
});

/** POST /api/alerts/unsubscribe — إلغاء الاشتراك (وكمان RFC 8058 one-click) */
alertsRouter.post('/alerts/unsubscribe', async (req, res) => {
  const token =
    typeof req.body?.token === 'string' ? req.body.token : String(req.query.token ?? '');
  const result = token ? await unsubscribeAlert(token) : 'invalid';

  if (!wantsHtml(req)) {
    res.status(result === 'invalid' ? 404 : 200).json({ data: { state: result } });
    return;
  }

  if (result === 'invalid') {
    sendPage(res, page('الرابط مش صحيح', '<p>الرابط ده مش متعّرّف عليه.</p>', 404));
    return;
  }

  sendPage(
    res,
    page(
      'تم إلغاء الاشتراك',
      `<p>مش هتوصلك تنبيهات على الإيميل ده تاني. ولو غيرت رأيك، تقدر تسجّل من جديد في أي وقت.</p>
       <p><a class="btn" href="${escapeHtml(env.siteUrl)}/alerts">صفحة التنبيهات</a></p>`,
    ),
  );
});
