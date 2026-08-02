import type { Job } from 'bullmq';
import type { Logger } from 'pino';

/**
 * Roadmap V2 C8 — a Worker's 'failed' event fires once per exhausted
 * attempt, not just the last one (retries themselves are configured
 * queue-side, see api/src/notifications/notifications.module.ts's
 * `defaultJobOptions`). Before this, index.ts logged every single one at
 * `error` with an identical message — indistinguishable noise for a
 * transient blip BullMQ is about to retry vs. a job that's truly dead.
 * This tells the two apart: `warn` while attempts remain, `error` (worded
 * "dead-lettered") once `attemptsMade` reaches the job's own configured
 * `attempts` — that's the point it settles into BullMQ's bounded failed
 * set for good, this system's dead-letter queue.
 */
export function logJobFailure(
  logger: Logger,
  label: string,
  job: Job | undefined,
  err: Error,
): void {
  if (!job) {
    logger.error({ err }, `${label} failed with no job context`);
    return;
  }

  const attemptsMade = job.attemptsMade ?? 0;
  const maxAttempts = job.opts?.attempts ?? 1;
  const fields = { err, jobId: job.id, attemptsMade, maxAttempts };

  if (attemptsMade >= maxAttempts) {
    logger.error(fields, `${label} exhausted all retries — dead-lettered`);
  } else {
    logger.warn(fields, `${label} failed, will retry`);
  }
}
