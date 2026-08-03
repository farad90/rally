import { Worker } from 'bullmq';
import type { Browser } from 'puppeteer';
import { config } from './config';
import {
  processCharterJob,
  TELEGRAM_CHARTER_QUEUE,
  TelegramCharterJob,
} from './charter-post-worker';

/**
 * The real BullMQ Worker wiring for charter jobs — same split-from-tests
 * reasoning as card-post-worker-runtime.ts, and shares that file's
 * already-launched `Browser` rather than launching a second Chromium
 * (index.ts owns the one shared instance).
 */
export interface CharterPostWorkerHandle {
  worker: Worker<TelegramCharterJob>;
  stop: () => Promise<void>;
}

export function startCharterPostWorker(browser: Browser): CharterPostWorkerHandle {
  const worker = new Worker<TelegramCharterJob>(
    TELEGRAM_CHARTER_QUEUE,
    (job) => processCharterJob(job.data, browser),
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
