import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { ChallengesService } from '../challenges/challenges.service';
import { StandingsService } from '../standings.service';
import { LadderRules } from '../format-rules/resolve';
import { DEADLINES_QUEUE } from './deadlines.service';

interface DeadlineJobData {
  challengeId?: string;
  fixtureId?: string;
}

/**
 * v2.3 §2.4: matchDeadlineDaysAfterAccept and resultReportingWindowHours
 * both fall through to the SAME noShowPolicy — one processor, one policy
 * application, not two parallel mechanisms for the two failure modes.
 * Every job re-checks current state and no-ops if already resolved by the
 * time it fires (a result may have landed in the meantime).
 */
@Processor(DEADLINES_QUEUE)
export class DeadlinesProcessor extends WorkerHost {
  private readonly logger = new Logger(DeadlinesProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly challenges: ChallengesService,
    private readonly standings: StandingsService,
  ) {
    super();
  }

  async process(job: Job<DeadlineJobData>): Promise<void> {
    switch (job.name) {
      case 'challenge-expiry':
        await this.challenges.expireIfStillPending(job.data.challengeId!);
        return;
      case 'match-deadline':
      case 'result-reporting-deadline':
        await this.applyNoShowPolicyIfUnresolved(job.data.fixtureId!);
        return;
      default:
        this.logger.warn(`Unknown deadline job: ${job.name}`);
    }
  }

  private async applyNoShowPolicyIfUnresolved(fixtureId: string) {
    const fixture = await this.prisma.fixture.findUnique({
      where: { id: fixtureId },
      include: { result: true, stage: true, challenge: true },
    });
    if (!fixture || fixture.result || fixture.status !== 'pending') return; // already resolved

    const rules = fixture.stage.config as unknown as LadderRules;
    if (rules.noShowPolicy === 'organizerReview') {
      // Phase 5's Activity Engine gives the organizer a real flagged-item
      // surface; until then this is a documented no-op (BACKEND-PROGRESS.md).
      this.logger.log(
        `Fixture ${fixtureId} needs organizer review (noShowPolicy: organizerReview)`,
      );
      return;
    }

    if (rules.noShowPolicy === 'voidChallenge') {
      await this.prisma.fixture.update({
        where: { id: fixtureId },
        data: { status: 'voided' },
      });
      return;
    }

    // forfeitToChallenger
    const challengerEntryId = fixture.challenge?.challengerEntryId;
    if (!challengerEntryId || !fixture.entryAId || !fixture.entryBId) return;
    const loserEntryId =
      challengerEntryId === fixture.entryAId
        ? fixture.entryBId
        : fixture.entryAId;

    await this.prisma.result.create({
      data: {
        fixtureId,
        scoreJson: { forfeit: true },
        winnerEntryId: challengerEntryId,
      },
    });
    await this.prisma.fixture.update({
      where: { id: fixtureId },
      data: { status: 'walkover' },
    });
    await this.standings.applyLadderMatchResult(
      fixture.stageId,
      challengerEntryId,
      loserEntryId,
      rules,
    );
  }
}
