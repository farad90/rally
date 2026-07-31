import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { ProgressionService } from '../progression.service';
import { BOX_ROLLOVER_QUEUE, BoxRolloverService } from './box-rollover.service';

interface BoxCycleEndJobData {
  competitionId: string;
  cycleNumber: number;
}

interface BoxStageConfigShape {
  boxLeague?: boolean;
  cycleNumber?: number;
  cycleLengthDays?: number;
}

/**
 * Fires `cycleLengthDays` after a Box League's current cycle started.
 * Re-checks state before acting (a manual close-cycle may already have
 * rolled this competition forward) — if so, this job is a no-op except
 * for re-arming the chain against the *current* cycle so automatic
 * rollover keeps working even after a manual close, rather than dying
 * silently. Otherwise it performs the rollover itself and immediately
 * schedules the next cycle's end, keeping the chain self-perpetuating —
 * only the very first job (scheduled at Box League creation time,
 * `CompetitionsService.create`) needs an external trigger.
 */
@Processor(BOX_ROLLOVER_QUEUE)
export class BoxRolloverProcessor extends WorkerHost {
  private readonly logger = new Logger(BoxRolloverProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly progression: ProgressionService,
    private readonly boxRollover: BoxRolloverService,
  ) {
    super();
  }

  async process(job: Job<BoxCycleEndJobData>): Promise<void> {
    if (job.name !== 'box-cycle-end') {
      this.logger.warn(`Unknown box-rollover job: ${job.name}`);
      return;
    }
    const { competitionId, cycleNumber } = job.data;

    const boxStages = await this.prisma.stage.findMany({
      where: { competitionId },
    });
    const boxes = boxStages.filter(
      (s) => (s.config as unknown as BoxStageConfigShape).boxLeague === true,
    );
    if (boxes.length === 0) return; // competition/format changed under us — nothing to do

    const currentCycle = Math.max(
      ...boxes.map(
        (s) => (s.config as unknown as BoxStageConfigShape).cycleNumber!,
      ),
    );
    const rules = boxes[0].config as unknown as BoxStageConfigShape;
    const cycleLengthDays = rules.cycleLengthDays ?? 21;

    if (currentCycle > cycleNumber) {
      // A manual close-cycle already advanced past what this job expected
      // — re-arm against the cycle that's actually current so future
      // automatic rollovers keep firing.
      await this.boxRollover.scheduleCycleEnd(
        competitionId,
        currentCycle,
        new Date(Date.now() + cycleLengthDays * 86_400_000),
      );
      return;
    }

    await this.progression.closeBoxLeagueCycleSystem(competitionId);
    await this.boxRollover.scheduleCycleEnd(
      competitionId,
      currentCycle + 1,
      new Date(Date.now() + cycleLengthDays * 86_400_000),
    );
  }
}
