import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { ChallengesService } from '../challenges/challenges.service';
import { StandingsService } from '../standings.service';
import { ProgressionService } from '../progression.service';
import { LadderRules } from '../format-rules/resolve';
import { ActivityService } from '../../activity/activity.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { TelegramCardPosterService } from '../../notifications/telegram-card-poster';
import { DEADLINES_QUEUE } from './deadlines.service';

interface DeadlineJobData {
  challengeId?: string;
  fixtureId?: string;
}

/**
 * v2.3 §2.4: matchDeadlineDaysAfterAccept and resultReportingWindowHours
 * both fall through to the SAME noShowPolicy for LADDER fixtures — one
 * processor, one policy application, not two parallel mechanisms for the
 * two failure modes. Every job re-checks current state and no-ops if
 * already resolved by the time it fires (a result may have landed in the
 * meantime).
 *
 * B2 (Roadmap V2) extended this to non-ladder fixtures, which have no
 * `noShowPolicy` field at all — they use `walkoverPolicy` instead (v2.4
 * §1), fed by a NEW trigger point: `ResultsService.scheduleFixture`
 * (organizer-scheduled formats have no chat-based scheduling flow the
 * way Ladder does). See `applyWalkoverPolicy` below.
 */
@Processor(DEADLINES_QUEUE)
export class DeadlinesProcessor extends WorkerHost {
  private readonly logger = new Logger(DeadlinesProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly challenges: ChallengesService,
    private readonly standings: StandingsService,
    private readonly progression: ProgressionService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly cardPoster: TelegramCardPosterService,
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
        await this.applyDeadlinePolicyIfUnresolved(job.data.fixtureId!);
        return;
      default:
        this.logger.warn(`Unknown deadline job: ${job.name}`);
    }
  }

  private async loadFixtureForDeadline(fixtureId: string) {
    return this.prisma.fixture.findUnique({
      where: { id: fixtureId },
      include: {
        result: true,
        stage: { include: { competition: true } },
        challenge: true,
      },
    });
  }

  private async applyDeadlinePolicyIfUnresolved(fixtureId: string) {
    const fixture = await this.loadFixtureForDeadline(fixtureId);
    if (!fixture) return;

    if (fixture.stage.type === 'ladder') {
      await this.applyLadderNoShowPolicy(fixture);
    } else {
      await this.applyWalkoverPolicy(fixture);
    }
  }

  private async applyLadderNoShowPolicy(
    fixture: NonNullable<
      Awaited<ReturnType<typeof this.loadFixtureForDeadline>>
    >,
  ) {
    if (fixture.result || fixture.status !== 'pending') return; // already resolved
    const fixtureId = fixture.id;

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

  /**
   * v2.4 §1 `walkoverPolicy` for organizer-scheduled formats (bracket,
   * pool, league, box league, team). Unlike ladder's `noShowPolicy`,
   * `walkoverPolicy` only has two values and no built-in notion of "which
   * side is at fault" — a judgment call was needed on what each value
   * does when this deadline fires, documented here rather than guessed
   * silently:
   *  - Nobody reported anything by the deadline (`fixture.result` is
   *    null): there's no fault signal in a genuinely symmetric no-report,
   *    so BOTH policy values fall through to a logged, notified no-op —
   *    mirrors ladder's own "if truly neither reports" `organizerReview`
   *    fallback (v2.3 §2.4's own wording), since `opponentAdvances` still
   *    needs an actual opponent to advance.
   *  - One side reported (`fixture.result` exists) but the other never
   *    confirmed/disputed by the deadline: THIS is the one case with a
   *    real fault signal. `opponentAdvances` treats the silent side as a
   *    de facto forfeit and auto-confirms the pending result (attributed
   *    to the organizer, mirroring `organizerOverride`'s own convention
   *    for a confirm that isn't the reporter's opponent). `organizerReview`
   *    leaves it exactly as `disputeResult`/`organizerOverride` already
   *    expect to find it — reported, unconfirmed — and only notifies.
   *  - An active dispute (`disputedAt` set) is never auto-resolved by
   *    either policy value — a real dispute always needs a human.
   */
  private async applyWalkoverPolicy(
    fixture: NonNullable<
      Awaited<ReturnType<typeof this.loadFixtureForDeadline>>
    >,
  ) {
    const fixtureId = fixture.id;
    if (fixture.status === 'walkover' || fixture.status === 'voided') return;
    if (fixture.result?.confirmedByUserId) return; // already resolved
    if (fixture.result?.disputedAt) return; // an active dispute needs a human

    const rules = fixture.stage.config as unknown as {
      walkoverPolicy: 'opponentAdvances' | 'organizerReview';
    };
    const organizerUserId = fixture.stage.competition.createdByUserId;

    if (!fixture.result) {
      this.logger.log(
        `Fixture ${fixtureId} needs organizer review — no result reported by the deadline (walkoverPolicy: ${rules.walkoverPolicy})`,
      );
      await this.notifications.notify(
        organizerUserId,
        'competitions',
        'notif_fixture_needs_review',
        { fixtureId, competitionId: fixture.stage.competitionId },
      );
      return;
    }

    if (rules.walkoverPolicy === 'organizerReview') {
      this.logger.log(
        `Fixture ${fixtureId} needs organizer review — a reported result was never confirmed by the deadline (walkoverPolicy: organizerReview)`,
      );
      await this.notifications.notify(
        organizerUserId,
        'competitions',
        'notif_fixture_needs_review',
        { fixtureId, competitionId: fixture.stage.competitionId },
      );
      return;
    }

    // opponentAdvances: the silent side is a de facto forfeit.
    const winnerEntryId = fixture.result.winnerEntryId!;
    if (!winnerEntryId || !fixture.entryAId || !fixture.entryBId) return;
    const loserEntryId =
      winnerEntryId === fixture.entryAId ? fixture.entryBId : fixture.entryAId;

    await this.prisma.result.update({
      where: { fixtureId },
      data: { confirmedByUserId: organizerUserId, disputedAt: null },
    });
    await this.prisma.fixture.update({
      where: { id: fixtureId },
      data: { status: 'played' },
    });

    if (fixture.parentFixtureId) {
      await this.progression.maybeResolveTeamTie(fixture.parentFixtureId);
      return;
    }

    await this.progression.applyStageProgression(
      fixture.stage,
      fixtureId,
      winnerEntryId,
      loserEntryId,
    );
    const matchResultActivity = await this.activity.create({
      type: 'matchResult',
      payload: {
        fixtureId,
        winnerEntryId,
        loserEntryId,
        scoreJson: fixture.result.scoreJson,
      },
      competitionId: fixture.stage.competitionId,
    });
    await this.cardPoster.enqueueIfEligible(matchResultActivity.id);

    const loserEntry = await this.prisma.entry.findUniqueOrThrow({
      where: { id: loserEntryId },
    });
    for (const memberUserId of loserEntry.memberUserIds as string[]) {
      await this.notifications.notify(
        memberUserId,
        'competitions',
        'notif_match_result_confirmed',
        {
          fixtureId,
          winnerEntryId,
          competitionId: fixture.stage.competitionId,
        },
      );
    }
  }
}
