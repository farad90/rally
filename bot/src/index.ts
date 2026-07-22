import { startBot, stopBot } from './bot';
import { startNotificationWorker } from './notification-worker';

startBot().catch((err) => {
  console.error('Failed to start Rally bot:', err);
  process.exit(1);
});

const notificationWorker = startNotificationWorker();
notificationWorker.on('failed', (job, err) => {
  console.error(`Telegram notification job ${job?.id} failed:`, err);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    console.log(`${signal} received, stopping Rally bot…`);
    Promise.all([stopBot(), notificationWorker.close()]).finally(() =>
      process.exit(0),
    );
  });
}
