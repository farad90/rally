import { Worker } from 'bullmq';
import type { Browser } from 'puppeteer';
import { config } from './config';
import {
  processCardJob,
  TELEGRAM_CARD_QUEUE,
  TelegramCardJob,
} from './card-post-worker';

/**
 * The real BullMQ Worker wiring for card jobs — split from
 * card-post-worker.ts so that file (and its tests) never import the real
 * `puppeteer` package. See that file's header comment for why.
 *
 * Takes an already-launched `Browser` rather than launching its own —
 * index.ts launches ONE shared Puppeteer instance and passes it to both
 * this and charter-post-worker-runtime.ts. Puppeteer is a genuinely heavy
 * dependency (a full bundled Chromium, ~700MB on disk once downloaded —
 * confirmed on this machine's cache, and a real child process, not a
 * library call), so a second render worker reusing the first one's
 * browser instead of launching its own avoids paying that cost twice.
 */
export interface CardPostWorkerHandle {
  worker: Worker<TelegramCardJob>;
  stop: () => Promise<void>;
}

export function startCardPostWorker(browser: Browser): CardPostWorkerHandle {
  const worker = new Worker<TelegramCardJob>(
    TELEGRAM_CARD_QUEUE,
    (job) => processCardJob(job.data, browser),
    {
      connection: {
        host: config.redisHost,
        port: config.redisPort,
        password: config.redisPassword,
      },
    },
  );
  return {
    worker,
    stop: async () => {
      await worker.close();
    },
  };
}
