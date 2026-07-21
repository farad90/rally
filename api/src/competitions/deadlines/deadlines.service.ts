import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

export const DEADLINES_QUEUE = 'ladder-deadlines';

export type DeadlineJobName =
  'challenge-expiry' | 'match-deadline' | 'result-reporting-deadline';

/**
 * Schedules the three deadline checks the Ladder Rules Engine needs
 * (v2.3 §2.3-§2.4): challengeResponseWindowHours auto-expiry,
 * matchDeadlineDaysAfterAccept, and resultReportingWindowHours. Each job
 * re-checks current state when it fires and no-ops if already resolved —
 * scheduling a job is cheap and idempotent-safe, so we always schedule one
 * rather than trying to predict whether it'll still be relevant.
 */
@Injectable()
export class DeadlinesService {
  constructor(@InjectQueue(DEADLINES_QUEUE) private readonly queue: Queue) {}

  async scheduleChallengeExpiry(challengeId: string, respondBy: Date) {
    await this.queue.add(
      'challenge-expiry',
      { challengeId },
      {
        delay: Math.max(0, respondBy.getTime() - Date.now()),
        jobId: `challenge-expiry-${challengeId}`,
      },
    );
  }

  async scheduleMatchDeadline(fixtureId: string, deadline: Date) {
    await this.queue.add(
      'match-deadline',
      { fixtureId },
      {
        delay: Math.max(0, deadline.getTime() - Date.now()),
        jobId: `match-deadline-${fixtureId}`,
      },
    );
  }

  async scheduleResultReportingDeadline(fixtureId: string, deadline: Date) {
    await this.queue.add(
      'result-reporting-deadline',
      { fixtureId },
      {
        delay: Math.max(0, deadline.getTime() - Date.now()),
        jobId: `result-reporting-deadline-${fixtureId}`,
      },
    );
  }
}
