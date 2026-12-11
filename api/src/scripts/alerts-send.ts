/**
 * تشغيل الملخص اليومي يدويًا: npm run alerts:send [-- --dry-run]
 *
 * dryRun بيعرض مين هيتابعله كام وظيفة من غير ما يبعت حاجة.
 */
import { prisma } from '../db';
import { mailConfig } from '../services/mail';
import { runAlertDigest } from '../services/alerts';

function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!domain) return '***';
  return `${user.slice(0, 2)}***@${domain}`;
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const mail = mailConfig();

  console.log(`mail provider: ${mail.provider} — ${mail.configured ? 'متظبّط' : mail.reason}`);
  if (!mail.configured && !dryRun) {
    console.error('مفيش مزوّد إرسال متظبّط — مفيش حاجة هتتبعت. استخدم --dry-run للمعاينة.');
    process.exitCode = 1;
    return;
  }

  const result = await runAlertDigest({ dryRun });
  for (const entry of result.entries) {
    const state = entry.sent ? 'اتبعت' : `متخطي (${entry.reason})`;
    console.log(`- ${maskEmail(entry.email)}: ${entry.matched} وظيفة — ${state}`);
  }
  console.log(
    `الخلاصة: ${result.checked} تنبيه، ${result.sent} رسالة، ${result.skipped} متخطي، ${result.failed} فشل` +
      (dryRun ? ' — معاينة بس' : ''),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
