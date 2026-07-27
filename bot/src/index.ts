import puppeteer from 'puppeteer';
import { startBot, stopBot } from './bot';
import { startNotificationWorker } from './notification-worker';
import { startCardPostWorker } from './card-post-worker-runtime';
import { startCharterPostWorker } from './charter-post-worker-runtime';

async function main() {
  startBot().catch((err) => {
    console.error('Failed to start Rally bot:', err);
    process.exit(1);
  });

  const notificationWorker = startNotificationWorker();
  notificationWorker.on('failed', (job, err) => {
    console.error(`Telegram notification job ${job?.id} failed:`, err);
  });

  // ONE headless Chromium instance shared by both the card and charter
  // render workers — see card-post-worker-runtime.ts's header comment for
  // why a second instance isn't launched per worker. Started alongside
  // the other workers, not gated behind MINI_APP_URL being set: without
  // it, jobs fail individually (visible via 'failed', same as any other
  // bad job) rather than silently never running.
  const browser = await puppeteer.launch({ headless: true });
  const cardPostWorkerHandle = startCardPostWorker(browser);
  cardPostWorkerHandle.worker.on('failed', (job, err) => {
    console.error(`Telegram card-post job ${job?.id} failed:`, err);
  });
  const charterPostWorkerHandle = startCharterPostWorker(browser);
  charterPostWorkerHandle.worker.on('failed', (job, err) => {
    console.error(`Telegram charter-post job ${job?.id} failed:`, err);
  });

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      console.log(`${signal} received, stopping Rally bot…`);
      Promise.all([
        stopBot(),
        notificationWorker.close(),
        cardPostWorkerHandle.stop(),
        charterPostWorkerHandle.stop(),
      ]).then(() => browser.close())
        .finally(() => process.exit(0));
    });
  }
}

main().catch((err) => {
  console.error('Failed to start Rally bot process:', err);
  process.exit(1);
});
