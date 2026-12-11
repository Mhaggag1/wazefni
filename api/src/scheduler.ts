import cron, { type ScheduledTask } from 'node-cron';
import { env } from './env';
import { runAlertDigest } from './services/alerts';
import { runIngestion } from './services/ingestion';

let running = false;
let task: ScheduledTask | null = null;

export function startScheduler(): void {
  if (!cron.validate(env.cron.schedule)) {
    console.warn(`[scheduler] invalid cron expression: "${env.cron.schedule}" — disabled`);
    return;
  }

  task = cron.schedule(env.cron.schedule, () => {
    void tick('cron');
  });

  console.log(`[scheduler] ingestion scheduled: "${env.cron.schedule}"`);

  startAlertDigest();

  // تشغيل أول مرة بعد الإقلاع (مش هيوقف السيرفر لو فشل)
  setTimeout(() => {
    void tick('startup');
  }, 1500);
}

/**
 * الملخص اليومي لتنبيهات الإيميل.
 *
 * منفصل عن جدول السحب عن قصد: السحب كل ٦ ساعات، والملخص مرة واحدة في اليوم
 * عشان الناس ما تتغرقش برسايل. ولو مزوّد الإرسال مش متظبّط، التشغيل بيفشل
 * ويسجّل السبب — مفيش إرسال وهمي.
 */
function startAlertDigest(): void {
  if (!env.alerts.digestEnabled) {
    console.log('[scheduler] alert digest disabled');
    return;
  }
  if (!cron.validate(env.alerts.digestCron)) {
    console.warn(`[scheduler] invalid digest cron: "${env.alerts.digestCron}" — disabled`);
    return;
  }

  cron.schedule(env.alerts.digestCron, () => void digestTick(), { timezone: env.alerts.digestTz });
  console.log(
    `[scheduler] alert digest scheduled: "${env.alerts.digestCron}" (${env.alerts.digestTz})`,
  );
}

async function digestTick(): Promise<void> {
  try {
    const result = await runAlertDigest();
    console.log(
      `[alerts] digest: checked=${result.checked} sent=${result.sent} ` +
        `skipped=${result.skipped} failed=${result.failed}`,
    );
  } catch (error) {
    console.error('[alerts] digest failed:', (error as Error).message);
  }
}

export function stopScheduler(): void {
  task?.stop();
  task = null;
}

async function tick(reason: 'cron' | 'startup'): Promise<void> {
  if (running) {
    console.log('[scheduler] previous run still active — skipping');
    return;
  }

  running = true;
  const startedAt = Date.now();
  try {
    const results = await runIngestion();
    const created = results.reduce((sum, item) => sum + item.created, 0);
    console.log(
      `[scheduler:${reason}] finished in ${Date.now() - startedAt}ms — ` +
        `${results.length} sources, ${created} new jobs`,
    );
  } catch (error) {
    console.error('[scheduler] ingestion crashed:', (error as Error).message);
  } finally {
    running = false;
  }
}
