/**
 * قوالب الرسايل — عربي، RTL، وHTML بسيط بيتعرض في كل عملاء الإيميل.
 *
 * مفيش تتبع ولا صور ولا بكسل — الرسالة محتواها اللي إنت شايفه بس.
 */

const FONT = "-apple-system, 'Segoe UI', Tahoma, Arial, sans-serif";
const INK = '#1a1c22';
const MUTED = '#5c6270';
const LINE = '#e3e6ec';
const BRAND = '#0f6f5c';

export interface AlertQuery {
  q?: string | null;
  city?: string | null;
  category?: string | null;
  employmentType?: string | null;
  remote?: boolean;
}

export interface DigestJob {
  title: string;
  url: string;
  company: string;
  city?: string | null;
  isRemote?: boolean;
  salary?: string | null;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** وصف عربي مقروء للفلتر اللي الزائر اختاره */
export function describeQuery(query: AlertQuery): string {
  const parts: string[] = [];
  if (query.q?.trim()) parts.push(`كلمة «${query.q.trim()}»`);
  if (query.category?.trim()) parts.push(`مجال ${query.category.trim()}`);
  if (query.city?.trim()) parts.push(`في ${query.city.trim()}`);
  if (query.remote) parts.push('عن بُعد');
  if (query.employmentType?.trim()) parts.push(`دوام ${query.employmentType.trim()}`);
  return parts.length ? parts.join(' — ') : 'كل الوظائف الجديدة';
}

function layout(preheader: string, body: string): string {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>وظّفني</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f4f5f7;font-family:${FONT};color:${INK};">
<span style="display:none;visibility:hidden;opacity:0;height:0;width:0;">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid ${LINE};border-radius:14px;">
  <tr><td style="padding:28px 24px;font-size:15px;line-height:1.9;color:${INK};">
    <div style="font-size:19px;font-weight:700;margin-bottom:18px;">وظّفني</div>
    ${body}
    <hr style="border:0;border-top:1px solid ${LINE};margin:24px 0 14px;">
    <p style="margin:0;font-size:12px;line-height:1.8;color:${MUTED};">
      وظّفني بيجمع إعلانات وظائف من مصادر متعددة. الإعلانات مملوكة لأصحابها،
      ورابط التقديم بيوديك للمصدر الأصلي.
    </p>
  </td></tr>
</table>
</body>
</html>`;
}

function button(href: string, label: string): string {
  return `<a href="${escapeHtml(href)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:700;font-size:15px;">${escapeHtml(label)}</a>`;
}

export function confirmationEmail(input: {
  query: AlertQuery;
  confirmUrl: string;
  ignoreUrlNote: string;
}): { subject: string; html: string; text: string } {
  const queryText = describeQuery(input.query);
  const subject = 'أكّد تنبيه الوظائف — وظّفني';

  const body = `
    <p style="margin:0 0 12px;">وصلنا طلب إنك تعرف أول ما تنزل وظائف جديدة تطابق:</p>
    <p style="margin:0 0 18px;padding:10px 14px;background:#f4f5f7;border-radius:10px;font-weight:700;">${escapeHtml(queryText)}</p>
    <p style="margin:0 0 18px;">اضغط على الزرار ده عشان تأكّد إن الإيميل ده بتاعك:</p>
    <p style="margin:0 0 18px;">${button(input.confirmUrl, 'أكّد التنبيه')}</p>
    <p style="margin:0 0 18px;font-size:13px;color:${MUTED};">
      أو افتح الرابط ده:<br>
      <a href="${escapeHtml(input.confirmUrl)}" style="color:${BRAND};word-break:break-all;">${escapeHtml(input.confirmUrl)}</a>
    </p>
    <p style="margin:0;font-size:13px;color:${MUTED};">
      مش هنبعتلك أي تنبيه قبل ما تأكّد. ولو مش إنت اللي طلبت التنبيه،
      ${escapeHtml(input.ignoreUrlNote)}
    </p>`;

  const text = [
    'وظّفني — تأكيد تنبيه الوظائف',
    '',
    `وصلنا طلب إنك تعرف أول ما تنزل وظائف جديدة تطابق: ${queryText}`,
    '',
    'أكّد التنبيه من الرابط ده:',
    input.confirmUrl,
    '',
    `مش هنبعتلك أي تنبيه قبل ما تأكّد. ولو مش إنت اللي طلبت التنبيه، ${input.ignoreUrlNote}`,
  ].join('\n');

  return { subject, html: layout(`أكّد تنبيه الوظائف: ${queryText}`, body), text };
}

export function digestEmail(input: {
  query: AlertQuery;
  jobs: DigestJob[];
  siteUrl: string;
  unsubscribeUrl: string;
}): { subject: string; html: string; text: string } {
  const count = input.jobs.length;
  const queryText = describeQuery(input.query);
  const subject = `${count} ${count === 1 ? 'وظيفة جديدة' : 'وظائف جديدة'} تطابق تنبيهك — وظّفني`;

  const items = input.jobs
    .map((job) => {
      const meta = [job.company, job.isRemote ? 'عن بُعد' : job.city].filter(Boolean).join(' · ');
      return `
      <tr><td style="padding:14px 0;border-bottom:1px solid ${LINE};">
        <a href="${escapeHtml(job.url)}" style="color:${INK};font-weight:700;text-decoration:none;font-size:15px;">${escapeHtml(job.title)}</a>
        <div style="font-size:13px;color:${MUTED};margin-top:4px;">${escapeHtml(meta)}</div>
        ${job.salary ? `<div style="font-size:13px;color:${BRAND};margin-top:4px;">${escapeHtml(job.salary)}</div>` : ''}
      </td></tr>`;
    })
    .join('');

  const body = `
    <p style="margin:0 0 6px;">نزل ${count === 1 ? 'إعلان جديد' : `${count} إعلانات جديدة`} ${count === 1 ? 'يطابق' : 'تطابق'} تنبيهك:</p>
    <p style="margin:0 0 18px;font-size:13px;color:${MUTED};">${escapeHtml(queryText)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items}</table>
    <p style="margin:20px 0 0;">${button(`${input.siteUrl}/jobs`, 'شوف كل الوظائف')}</p>
    <p style="margin:18px 0 0;font-size:12px;color:${MUTED};">
      وصلتك الرسالة دي لأنك أكّدت تنبيه وظائف على وظّفني.
      <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:${MUTED};">إلغاء الاشتراك</a>
    </p>`;

  const text = [
    `وظّفني — ${count} ${count === 1 ? 'وظيفة جديدة' : 'وظائف جديدة'} تطابق تنبيهك`,
    '',
    `التنبيه: ${queryText}`,
    '',
    ...input.jobs.map((job) => {
      const meta = [job.company, job.isRemote ? 'عن بُعد' : job.city].filter(Boolean).join(' · ');
      return `- ${job.title}\n  ${meta}${job.salary ? `\n  ${job.salary}` : ''}\n  ${job.url}`;
    }),
    '',
    `كل الوظائف: ${input.siteUrl}/jobs`,
    `إلغاء الاشتراك: ${input.unsubscribeUrl}`,
  ].join('\n');

  return { subject, html: layout(`${count} وظائف جديدة تطابق تنبيهك`, body), text };
}
