import { randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../db';
import { env } from '../../env';
import { mailConfig, sendMail } from '../mail';
import { confirmationEmail, digestEmail } from '../mail/templates';

/**
 * تنبيهات الوظائف بالإيميل.
 *
 * القواعد اللي الكود ده ماشي عليها:
 * - التسجيل مش تنبيه فعّال قبل التأكيد من الإيميل (double opt-in).
 * - مفيش إرسال من غير مزوّد متظبّط: بنقول "مش مفعّل" صريح، مش بنسجّل إرسال وهمي.
 * - كل رسالة فيها طريق إلغاء اشتراك شغّال، والتوكن هو الإثبات.
 * - بنخزّن الإيميل والفلتر بس — مفيش عنوان IP ولا تتبّع فتح.
 */

export type AlertStatus = 'pending' | 'confirmed' | 'unsubscribed';

export interface AlertInput {
  email: string;
  q?: string | null;
  city?: string | null;
  category?: string | null;
  employmentType?: string | null;
  remote?: boolean;
}

export type CreateAlertResult =
  | { ok: true; state: 'pending' | 'already_confirmed'; id: string }
  | { ok: false; reason: 'invalid_email' | 'mail_not_configured' | 'too_many' | 'send_failed'; message: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** في Postgres البحث حساس لحالة الحروف وفي SQLite لأ — بنظبطه حسب قاعدة البيانات */
const dbIsPostgres = (env.databaseUrl ?? '').startsWith('postgres');

function contains(field: 'title' | 'description', value: string): Prisma.JobWhereInput {
  return (
    dbIsPostgres
      ? { [field]: { contains: value, mode: 'insensitive' } }
      : { [field]: { contains: value } }
  ) as Prisma.JobWhereInput;
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function newToken(): string {
  return randomBytes(24).toString('base64url');
}

/** رابط التأكيد — بيوصل على نفس دومين الموقع (الـ /api بيتحوّل للـ API) */
export function confirmUrl(token: string): string {
  return `${env.alerts.publicBaseUrl}/api/alerts/confirm?token=${encodeURIComponent(token)}`;
}

export function unsubscribeUrl(token: string): string {
  return `${env.alerts.publicBaseUrl}/api/alerts/unsubscribe?token=${encodeURIComponent(token)}`;
}

function signature(input: AlertInput): string {
  return [
    normalizeEmail(input.email),
    (input.q ?? '').trim(),
    (input.city ?? '').trim(),
    (input.category ?? '').trim(),
    (input.employmentType ?? '').trim(),
    input.remote ? '1' : '0',
  ].join('|');
}

/** فلتر الوظائف اللي بيطابق تنبيه معيّن */
export function matchFilters(alert: AlertInput): Prisma.JobWhereInput[] {
  const filters: Prisma.JobWhereInput[] = [];

  if (alert.city?.trim()) filters.push({ city: alert.city.trim() });
  if (alert.category?.trim()) filters.push({ category: { slug: alert.category.trim() } });
  if (alert.employmentType?.trim()) filters.push({ employmentType: alert.employmentType.trim() });
  if (alert.remote) filters.push({ isRemote: true });

  const q = (alert.q ?? '').trim();
  if (q) {
    const words = q
      .split(/[\s,،]+/)
      .map((word) => word.trim())
      .filter((word) => word.length >= 2)
      .slice(0, 4);
    const needles = words.length ? words : [q];
    filters.push({
      OR: needles.flatMap((needle) => [contains('title', needle), contains('description', needle)]),
    });
  }

  return filters;
}

async function sendConfirmation(alert: {
  id: string;
  email: string;
  token: string;
  q: string | null;
  city: string | null;
  category: string | null;
  employmentType: string | null;
  remote: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const category = alert.category
    ? (await prisma.category.findUnique({ where: { slug: alert.category }, select: { name: true } }))?.name
    : null;

  const template = confirmationEmail({
    query: {
      q: alert.q,
      city: alert.city,
      category,
      employmentType: alert.employmentType,
      remote: alert.remote,
    },
    confirmUrl: confirmUrl(alert.token),
    ignoreUrlNote: 'تجاهل الرسالة وخلاص — مش هيحصل حاجة.',
  });

  const result = await sendMail({
    to: alert.email,
    subject: template.subject,
    html: template.html,
    text: template.text,
    headers: { 'auto-submitted': 'auto-generated' },
  });

  if (!result.ok) {
    console.warn(`[alerts] confirmation failed for ${alert.id}: ${result.error ?? 'unknown'}`);
    return { ok: false, error: result.error };
  }
  return { ok: true };
}

export async function createAlert(input: AlertInput): Promise<CreateAlertResult> {
  const email = normalizeEmail(input.email ?? '');
  if (!EMAIL_PATTERN.test(email) || email.length > 160) {
    return { ok: false, reason: 'invalid_email', message: 'اكتب إيميل صحيح.' };
  }

  const mail = mailConfig();
  if (!mail.configured) {
    // مفيش مزوّد = مفيش تسجيل. مش بنحتفظ بالإيميل لو مش قادرين نخدمه.
    return {
      ok: false,
      reason: 'mail_not_configured',
      message: 'تنبيهات الإيميل مش مفعّلة دلوقتي.',
    };
  }

  const wanted = signature(input);
  const existing = await prisma.jobAlert.findMany({
    where: { email },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  const same = existing.find((alert) => signature(alert) === wanted);
  if (same?.status === 'confirmed') {
    return { ok: true, state: 'already_confirmed', id: same.id };
  }
  if (same?.status === 'pending') {
    const resent = await sendConfirmation(same);
    if (!resent.ok) return { ok: false, reason: 'send_failed', message: 'تعذّر إرسال رسالة التأكيد. جرّب تاني بعد شوية.' };
    return { ok: true, state: 'pending', id: same.id };
  }

  const active = existing.filter((alert) => alert.status !== 'unsubscribed');
  if (active.length >= env.alerts.maxPerEmail) {
    return {
      ok: false,
      reason: 'too_many',
      message: `الإيميل ده عليه ${active.length} تنبيهات بالفعل. اقفل واحد منهم الأول.`,
    };
  }

  const alert = await prisma.jobAlert.create({
    data: {
      email,
      q: input.q?.trim() || null,
      city: input.city?.trim() || null,
      category: input.category?.trim() || null,
      employmentType: input.employmentType?.trim() || null,
      remote: input.remote ?? false,
      status: 'pending',
      token: newToken(),
    },
  });

  const sent = await sendConfirmation(alert);
  if (!sent.ok) {
    // مفيش رسالة تأكيد = مفيش فايدة من الصف. بنشيله بدل ما يفضل معلّق للأبد.
    await prisma.jobAlert.delete({ where: { id: alert.id } }).catch(() => {});
    return { ok: false, reason: 'send_failed', message: 'تعذّر إرسال رسالة التأكيد. جرّب تاني بعد شوية.' };
  }

  return { ok: true, state: 'pending', id: alert.id };
}

export type TokenResult = 'ok' | 'already' | 'invalid' | 'unsubscribed';

export async function confirmAlert(token: string): Promise<TokenResult> {
  const alert = await prisma.jobAlert.findUnique({ where: { token } });
  if (!alert) return 'invalid';
  if (alert.status === 'unsubscribed') return 'unsubscribed';
  if (alert.status === 'confirmed') return 'already';

  await prisma.jobAlert.update({
    where: { id: alert.id },
    data: { status: 'confirmed', confirmedAt: new Date() },
  });
  return 'ok';
}

export async function unsubscribeAlert(token: string): Promise<TokenResult> {
  const alert = await prisma.jobAlert.findUnique({ where: { token } });
  if (!alert) return 'invalid';
  if (alert.status === 'unsubscribed') return 'already';

  await prisma.jobAlert.update({
    where: { id: alert.id },
    data: { status: 'unsubscribed', unsubscribedAt: new Date() },
  });
  return 'ok';
}

export interface DigestEntry {
  alertId: string;
  email: string;
  matched: number;
  sent: boolean;
  reason?: string;
}

export interface DigestResult {
  dryRun: boolean;
  checked: number;
  sent: number;
  skipped: number;
  failed: number;
  entries: DigestEntry[];
}

function salaryLabel(job: {
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  salaryPeriod: string | null;
}): string | null {
  if (!job.salaryMin && !job.salaryMax) return null;
  const period = job.salaryPeriod === 'year' ? 'في السنة' : job.salaryPeriod === 'month' ? 'في الشهر' : '';
  const currency = job.currency ?? '';
  const range =
    job.salaryMin && job.salaryMax
      ? `${job.salaryMin.toLocaleString('en-US')} – ${job.salaryMax.toLocaleString('en-US')}`
      : (job.salaryMin ?? job.salaryMax)!.toLocaleString('en-US');
  return `${range} ${currency} ${period}`.trim();
}

/**
 * الملخص اليومي: كل تنبيه مؤكّد، بنجيب الوظائف اللي اتضافت بعد آخر رسالة،
 * ونبعت رسالة واحدة فيها أحدثها. الوظيفة اللي اتبعتت مرة مش بتتبعت تاني.
 */
export async function runAlertDigest(
  options: { dryRun?: boolean; limit?: number } = {},
): Promise<DigestResult> {
  const dryRun = options.dryRun ?? false;
  const mail = mailConfig();
  const result: DigestResult = { dryRun, checked: 0, sent: 0, skipped: 0, failed: 0, entries: [] };

  if (!mail.configured && !dryRun) {
    throw new Error(`mail_not_configured: ${mail.reason ?? 'unknown'}`);
  }

  const alerts = await prisma.jobAlert.findMany({
    where: { status: 'confirmed' },
    orderBy: { createdAt: 'asc' },
    take: options.limit ?? 500,
  });

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  let sentToday = await prisma.alertDelivery.count({ where: { sentAt: { gte: todayStart } } });

  for (const alert of alerts) {
    result.checked += 1;
    const since = alert.lastSentAt ?? alert.confirmedAt ?? alert.createdAt;

    const candidates = await prisma.job.findMany({
      where: { AND: [{ createdAt: { gt: since } }, ...matchFilters(alert)] },
      orderBy: [{ score: 'desc' }, { createdAt: 'desc' }],
      take: 30,
      select: {
        id: true,
        slug: true,
        title: true,
        city: true,
        isRemote: true,
        salaryMin: true,
        salaryMax: true,
        currency: true,
        salaryPeriod: true,
        company: { select: { name: true } },
      },
    });

    const delivered = candidates.length
      ? await prisma.alertDelivery.findMany({
          where: { alertId: alert.id, jobId: { in: candidates.map((job) => job.id) } },
          select: { jobId: true },
        })
      : [];
    const deliveredIds = new Set(delivered.map((row) => row.jobId));
    const fresh = candidates.filter((job) => !deliveredIds.has(job.id)).slice(0, env.alerts.maxJobsPerDigest);

    if (!fresh.length) {
      result.skipped += 1;
      result.entries.push({ alertId: alert.id, email: alert.email, matched: 0, sent: false, reason: 'no_new_jobs' });
      if (!dryRun) {
        await prisma.jobAlert.update({ where: { id: alert.id }, data: { lastCheckedAt: new Date() } });
      }
      continue;
    }

    if (sentToday >= env.mail.dailyLimit) {
      result.failed += 1;
      result.entries.push({ alertId: alert.id, email: alert.email, matched: fresh.length, sent: false, reason: 'daily_limit' });
      break;
    }

    if (dryRun) {
      result.entries.push({ alertId: alert.id, email: alert.email, matched: fresh.length, sent: false, reason: 'dry_run' });
      continue;
    }

    const category = alert.category
      ? (await prisma.category.findUnique({ where: { slug: alert.category }, select: { name: true } }))?.name
      : null;

    const template = digestEmail({
      query: {
        q: alert.q,
        city: alert.city,
        category,
        employmentType: alert.employmentType,
        remote: alert.remote,
      },
      jobs: fresh.map((job) => ({
        title: job.title,
        url: `${env.siteUrl}/jobs/${job.slug}`,
        company: job.company.name,
        city: job.city,
        isRemote: job.isRemote,
        salary: salaryLabel(job),
      })),
      siteUrl: env.siteUrl,
      unsubscribeUrl: unsubscribeUrl(alert.token),
    });

    const sent = await sendMail({
      to: alert.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      headers: {
        // إلغاء الاشتراك بضغطة واحدة (RFC 8058) — جوجل وياهو بيطلبوه للمرسلين الجماعيين
        'List-Unsubscribe': `<${unsubscribeUrl(alert.token)}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    });

    if (!sent.ok) {
      result.failed += 1;
      result.entries.push({ alertId: alert.id, email: alert.email, matched: fresh.length, sent: false, reason: sent.error ?? 'send_failed' });
      continue;
    }

    await prisma.$transaction([
      // upsert بدل createMany: skipDuplicates مش مدعوم على SQLite،
      // والـ upsert شغّال على الاتنين (والتكرار أصلاً مستبعد قبل كده)
      ...fresh.map((job) =>
        prisma.alertDelivery.upsert({
          where: { alertId_jobId: { alertId: alert.id, jobId: job.id } },
          update: {},
          create: { alertId: alert.id, jobId: job.id },
        }),
      ),
      prisma.jobAlert.update({
        where: { id: alert.id },
        data: { lastSentAt: new Date(), lastCheckedAt: new Date(), sendCount: { increment: 1 } },
      }),
    ]);

    sentToday += 1;
    result.sent += 1;
    result.entries.push({ alertId: alert.id, email: alert.email, matched: fresh.length, sent: true });
  }

  return result;
}
