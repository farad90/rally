import { startBot, stopBot } from './bot';
import { startNotificationWorker } from './notification-worker';
import { startCardPostWorker } from './card-post-worker-runtime';

async function main() {
  startBot().catch((err) => {
    console.error('Failed to start Rally bot:', err);
    process.exit(1);
  });

  const notificationWorker = startNotificationWorker();
  notificationWorker.on('failed', (job, err) => {
    console.error(`Telegram notification job ${job?.id} failed:`, err);
  });

  // Launches its own headless Chromium — see card-post-worker.ts's header
  // comment for the resource-footprint note. Started alongside the other
  // workers, not gated behind MINI_APP_URL being set: without it, jobs
  // fail individually (visible via 'failed', same as any other bad job)
  // rather than silently never running.
  const cardPostWorkerHandle = await startCardPostWorker();
  cardPostWorkerHandle.worker.on('failed', (job, err) => {
    console.error(`Telegram card-post job ${job?.id} failed:`, err);
  });

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      console.log(`${signal} received, stopping Rally bot…`);
      Promise.all([
        stopBot(),
        notificationWorker.close(),
        cardPostWorkerHandle.stop(),
      ]).finally(() => process.exit(0));
    });
  }
}

main().catch((err) => {
  console.error('Failed to start Rally bot process:', err);
  process.exit(1);
});
