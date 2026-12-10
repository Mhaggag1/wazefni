import cron, { type ScheduledTask } from 'node-cron';
import { env } from './env';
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

  // تشغيل أول مرة بعد الإقلاع (مش هيوقف السيرفر لو فشل)
  setTimeout(() => {
    void tick('startup');
  }, 1500);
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
