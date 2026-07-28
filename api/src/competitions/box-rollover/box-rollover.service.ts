import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

export const BOX_ROLLOVER_QUEUE = 'box-league-rollover';

/**
 * Schedules the automatic Box League cycle-end trigger (v2.4 §4.2,
 * stage 8.8 A5) — the "second, automatic layer" the brief calls for on
 * top of the manual close-cycle endpoint. Same "always schedule, let the
 * processor re-check on fire" philosophy as `DeadlinesService`: a job is
 * scheduled once per cycle, keyed by a deterministic jobId so a manual
 * close-cycle before the timer fires doesn't produce a duplicate.
 */
@Injectable()
export class BoxRolloverService {
  constructor(
    @InjectQueue(BOX_ROLLOVER_QUEUE) private readonly queue: Queue,
  ) {}

  async scheduleCycleEnd(
    competitionId: string,
    cycleNumber: number,
    cycleEndsAt: Date,
  ) {
    await this.queue.add(
      'box-cycle-end',
      { competitionId, cycleNumber },
      {
        delay: Math.max(0, cycleEndsAt.getTime() - Date.now()),
        jobId: `box-cycle-end-${competitionId}-${cycleNumber}`,
      },
    );
  }
}
