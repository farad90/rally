import type { Job } from 'bullmq';
import type { Logger } from 'pino';
import { logJobFailure } from './job-failure-logging';

function makeLogger() {
  return { warn: jest.fn(), error: jest.fn() } as unknown as Logger;
}

function makeJob(attemptsMade: number, attempts: number): Job {
  return {
    id: 'job-1',
    attemptsMade,
    opts: { attempts },
  } as unknown as Job;
}

describe('logJobFailure', () => {
  it('logs at warn when attempts remain', () => {
    const logger = makeLogger();
    const err = new Error('boom');
    logJobFailure(logger, 'Telegram notification job', makeJob(1, 5), err);

    expect(logger.warn).toHaveBeenCalledWith(
      { err, jobId: 'job-1', attemptsMade: 1, maxAttempts: 5 },
      'Telegram notification job failed, will retry',
    );
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('logs at error, worded "dead-lettered", once attempts are exhausted', () => {
    const logger = makeLogger();
    const err = new Error('boom');
    logJobFailure(logger, 'Telegram card-post job', makeJob(5, 5), err);

    expect(logger.error).toHaveBeenCalledWith(
      { err, jobId: 'job-1', attemptsMade: 5, maxAttempts: 5 },
      'Telegram card-post job exhausted all retries — dead-lettered',
    );
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('treats a missing attempts config as a single-attempt job (exhausted on the first failure)', () => {
    const logger = makeLogger();
    const err = new Error('boom');
    const job = { id: 'job-2', attemptsMade: 1, opts: {} } as unknown as Job;
    logJobFailure(logger, 'Telegram charter-post job', job, err);

    expect(logger.error).toHaveBeenCalledWith(
      { err, jobId: 'job-2', attemptsMade: 1, maxAttempts: 1 },
      'Telegram charter-post job exhausted all retries — dead-lettered',
    );
  });

  it('logs at error with no job context when BullMQ hands back an undefined job', () => {
    const logger = makeLogger();
    const err = new Error('boom');
    logJobFailure(logger, 'Telegram notification job', undefined, err);

    expect(logger.error).toHaveBeenCalledWith(
      { err },
      'Telegram notification job failed with no job context',
    );
    expect(logger.warn).not.toHaveBeenCalled();
  });
});
