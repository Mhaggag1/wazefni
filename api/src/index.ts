import { prisma } from './db';
import { env } from './env';
import { startScheduler, stopScheduler } from './scheduler';
import { createApp } from './app';

async function main(): Promise<void> {
  await prisma.$connect();
  console.log('[db] connected');

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[api] http://localhost:${env.port}`);
    console.log(`[api] health: http://localhost:${env.port}/api/health`);
  });

  if (env.cron.enabled) startScheduler();

  const shutdown = async (signal: string) => {
    console.log(`\n[api] ${signal} received — shutting down`);
    stopScheduler();
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch(async (error) => {
  console.error('[api] failed to start:', error);
  await prisma.$disconnect();
  process.exit(1);
});
