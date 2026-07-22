import { startBot, stopBot } from './bot';

startBot().catch((err) => {
  console.error('Failed to start Rally bot:', err);
  process.exit(1);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    console.log(`${signal} received, stopping Rally bot…`);
    stopBot().finally(() => process.exit(0));
  });
}
