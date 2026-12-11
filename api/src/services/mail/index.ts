import nodemailer from 'nodemailer';

import { env } from '../../env';

/**
 * إرسال الإيميل عبر مزوّد خارجي.
 *
 * تلات مسارات: Resend و Brevo على HTTP API، و SMTP لأي مزوّد بيديك
 * يوزر/باسورد — بما إنه بيغطّي Gmail بـ app password، وده اللي بيوصل inbox
 * من غير دومين متأكد. والمهم: لو مفيش مزوّد متظبّط، الدالة بترجّع skipped
 * وبتقول السبب — مفيش إرسال وهمي ولا تسجيل "اتبعت" لرسالة ما اتبعتتش.
 */
export type MailProvider = 'resend' | 'brevo' | 'smtp' | 'none';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
}

export interface MailResult {
  ok: boolean;
  provider: MailProvider;
  id?: string;
  error?: string;
  skipped?: boolean;
}

export interface MailConfig {
  provider: MailProvider;
  configured: boolean;
  reason?: string;
  from: string;
}

const PROVIDERS: MailProvider[] = ['resend', 'brevo', 'smtp', 'none'];

function providerOf(value: string): MailProvider {
  const provider = value as MailProvider;
  return PROVIDERS.includes(provider) ? provider : 'none';
}

export function mailConfig(): MailConfig {
  const provider = providerOf(env.mail.provider);
  let reason: string | undefined;

  if (provider === 'none') reason = 'MAIL_PROVIDER مش متظبّط';
  else if (!env.mail.from) reason = 'MAIL_FROM مش متظبّط';
  else if (provider === 'smtp') {
    if (!env.mail.smtp.user) reason = 'MAIL_SMTP_USER مش متظبّط';
    else if (!env.mail.smtp.password) reason = 'MAIL_SMTP_PASSWORD مش متظبّط';
  } else if (!env.mail.apiKey) reason = 'MAIL_API_KEY مش متظبّط';

  return { provider, configured: !reason, reason, from: env.mail.from };
}

/** "وظّفني <alerts@example.com>" → { name, email } */
function parseFrom(value: string): { name?: string; email: string } {
  const match = value.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (match) return { name: match[1] || undefined, email: match[2].trim() };
  return { email: value.trim() };
}

function endpoint(provider: MailProvider): string {
  if (env.mail.apiBaseUrl) return env.mail.apiBaseUrl;
  return provider === 'brevo' ? 'https://api.brevo.com/v3/smtp/email' : 'https://api.resend.com/emails';
}

function payloadFor(provider: MailProvider, message: MailMessage): Record<string, unknown> {
  const from = parseFrom(env.mail.from);
  if (provider === 'brevo') {
    return {
      sender: { email: from.email, ...(from.name ? { name: from.name } : {}) },
      to: [{ email: message.to }],
      subject: message.subject,
      htmlContent: message.html,
      textContent: message.text,
      ...(env.mail.replyTo ? { replyTo: { email: env.mail.replyTo } } : {}),
      ...(message.headers ? { headers: message.headers } : {}),
    };
  }

  return {
    from: env.mail.from,
    to: [message.to],
    subject: message.subject,
    html: message.html,
    text: message.text,
    ...(env.mail.replyTo ? { reply_to: env.mail.replyTo } : {}),
    ...(message.headers ? { headers: message.headers } : {}),
  };
}

export async function sendMail(message: MailMessage): Promise<MailResult> {
  const config = mailConfig();
  if (!config.configured) {
    return { ok: false, skipped: true, provider: config.provider, error: config.reason };
  }

  const provider = config.provider;

  // SMTP: مسار منفصل تمامًا — نفس القوالب والهيدرز، بس التوصيل بمكتبة SMTP
  if (provider === 'smtp') {
    try {
      const transporter = nodemailer.createTransport({
        host: env.mail.smtp.host,
        port: env.mail.smtp.port,
        secure: env.mail.smtp.port === 465,
        auth: { user: env.mail.smtp.user, pass: env.mail.smtp.password },
      });
      const info = await transporter.sendMail({
        from: env.mail.from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(env.mail.replyTo ? { replyTo: env.mail.replyTo } : {}),
        ...(message.headers ? { headers: message.headers } : {}),
      });
      return { ok: true, provider, id: info.messageId };
    } catch (error) {
      return { ok: false, provider, error: (error as Error).message };
    }
  }

  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (provider === 'brevo') headers['api-key'] = env.mail.apiKey;
  else headers.authorization = `Bearer ${env.mail.apiKey}`;

  try {
    const response = await fetch(endpoint(provider), {
      method: 'POST',
      headers,
      body: JSON.stringify(payloadFor(provider, message)),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      // جسم الرد بيفيد في التشخيص (دومين مش متأكد، مفتاح غلط...) — من غير أي مفتاح
      const body = (await response.text().catch(() => '')).slice(0, 300);
      return { ok: false, provider, error: `${response.status} ${body}`.trim() };
    }

    const data = (await response.json().catch(() => ({}))) as { id?: string; messageId?: string };
    return { ok: true, provider, id: data.id ?? data.messageId };
  } catch (error) {
    return { ok: false, provider, error: (error as Error).message };
  }
}
