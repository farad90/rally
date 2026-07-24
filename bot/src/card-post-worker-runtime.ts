import { Worker } from 'bullmq';
import puppeteer from 'puppeteer';
import { config } from './config';
import {
  processCardJob,
  TELEGRAM_CARD_QUEUE,
  TelegramCardJob,
} from './card-post-worker';

/**
 * The real puppeteer.launch() + BullMQ Worker wiring — split from
 * card-post-worker.ts so that file (and its tests) never import the real
 * `puppeteer` package. See that file's header comment for why.
 *
 * Puppeteer is a genuinely heavy new dependency: a full bundled Chromium
 * (~700MB on disk once downloaded — confirmed on this machine's cache) and
 * a real child process per screenshot, not a library call. One `Browser`
 * is launched here at worker startup and reused across every job (each
 * job opens/closes its own page) rather than paying Chromium's ~1-2s
 * launch cost per card.
 */
export interface CardPostWorkerHandle {
  worker: Worker<TelegramCardJob>;
  stop: () => Promise<void>;
}

export async function startCardPostWorker(): Promise<CardPostWorkerHandle> {
  const browser = await puppeteer.launch({ headless: true });
  const worker = new Worker<TelegramCardJob>(
    TELEGRAM_CARD_QUEUE,
    (job) => processCardJob(job.data, browser),
    { connection: { host: config.redisHost, port: config.redisPort } },
  );
  return {
    worker,
    stop: async () => {
      await worker.close();
      await browser.close();
    },
  };
}
