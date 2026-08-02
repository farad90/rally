// Roadmap V2 A11/1.6 — must be the first import, before anything else
// (see instrument.ts's own header comment for why).
import './instrument';
import * as Sentry from '@sentry/node';

import puppeteer from 'puppeteer';
import { startBot, stopBot, isBotPolling } from './bot';
import { startNotificationWorker } from './notification-worker';
import { startCardPostWorker } from './card-post-worker-runtime';
import { startCharterPostWorker } from './charter-post-worker-runtime';
import { logger } from './logger';
import { logJobFailure } from './job-failure-logging';
import { startHealthServer } from './health-server';
import { config } from './config';

async function main() {
  startBot().catch((err) => {
    logger.error({ err }, 'Failed to start Rally bot');
    Sentry.captureException(err, { tags: { phase: 'bot-startup' } });
    process.exit(1);
  });

  const notificationWorker = startNotificationWorker();
  notificationWorker.on('failed', (job, err) => {
    logJobFailure(logger, 'Telegram notification job', job, err);
  });

  // ONE headless Chromium instance shared by both the card and charter
  // render workers — see card-post-worker-runtime.ts's header comment for
  // why a second instance isn't launched per worker. Started alongside
  // the other workers, not gated behind MINI_APP_URL being set: without
  // it, jobs fail individually (visible via 'failed', same as any other
  // bad job) rather than silently never running.
  //
  // Roadmap V2 A7 — two flags required to launch Chromium at all inside
  // the Docker image, both found via a real container run, not assumed:
  // `--no-sandbox`/`--disable-setuid-sandbox` (without them, launch
  // fails outright with "Failed to launch the browser process" / a
  // crashpad socket error — Puppeteer's own documented symptom of its
  // sandbox needing capabilities a container's non-root user doesn't
  // have by default; safe here specifically because this browser only
  // ever navigates to Rally's own trusted card-render/charter-render
  // routes, never third-party or user-supplied URLs — Docker's own
  // container boundary is the actual isolation this process relies on),
  // and `--disable-dev-shm-usage` (Docker's default `/dev/shm` is 64MB,
  // confirmed via `df -h /dev/shm` inside the built image — too small
  // for Chromium's shared-memory needs and a well-documented cause of
  // exactly the same crashpad failure on its own; this flag makes
  // Chromium use `/tmp` instead, the standard fix, rather than this
  // repo's Dockerfile/compose needing a `shm_size` override). Harmless
  // outside Docker too (dev/CI), so this stays one unconditional launch
  // call rather than branching on environment.
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });
  const cardPostWorkerHandle = startCardPostWorker(browser);
  cardPostWorkerHandle.worker.on('failed', (job, err) => {
    logJobFailure(logger, 'Telegram card-post job', job, err);
  });
  const charterPostWorkerHandle = startCharterPostWorker(browser);
  charterPostWorkerHandle.worker.on('failed', (job, err) => {
    logJobFailure(logger, 'Telegram charter-post job', job, err);
  });

  // Roadmap V2 C9 — the container HEALTHCHECK this unblocks (bot/Dockerfile)
  // polls this; see health-server.ts's own header comment for why each of
  // these 4 signals matters independently.
  const healthServer = startHealthServer(
    () => ({
      botPolling: isBotPolling(),
      notificationWorkerRunning: notificationWorker.isRunning(),
      cardPostWorkerRunning: cardPostWorkerHandle.worker.isRunning(),
      charterPostWorkerRunning: charterPostWorkerHandle.worker.isRunning(),
    }),
    config.healthPort,
  );

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      logger.info({ signal }, 'Signal received, stopping Rally bot…');
      healthServer.close();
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
  logger.error({ err }, 'Failed to start Rally bot process');
  Sentry.captureException(err, { tags: { phase: 'process-startup' } });
  process.exit(1);
});
