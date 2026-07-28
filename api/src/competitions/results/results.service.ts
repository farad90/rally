import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StandingsService } from '../standings.service';
import { ProgressionService } from '../progression.service';
import { validateScore, SetScore } from '../engine/score-validation';

export interface ReporterSetScore {
  you: number;
  opp: number;
}
import { ScoringFormatConfig } from '../format-rules/scoring-format';
import { LadderRules, PoolRules } from '../format-rules/resolve';
import { ActivityService } from '../../activity/activity.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { TelegramCardPosterService } from '../../notifications/telegram-card-poster';

@Injectable()
export class ResultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly standings: StandingsService,
    private readonly progression: ProgressionService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly cardPoster: TelegramCardPosterService,
  ) {}

  private async loadFixtureContext(fixtureId: string) {
    const fixture = await this.prisma.fixture.findUnique({
      where: { id: fixtureId },
      include: {
        entryA: true,
        entryB: true,
        stage: { include: { competition: true } },
        result: true,
      },
    });
    if (!fixture) throw new NotFoundException('Fixture not found');
    return fixture;
  }

  private assertParticipant(
    fixture: Awaited<ReturnType<typeof this.loadFixtureContext>>,
    userId: string,
  ) {
    const memberIds = [
      ...((fixture.entryA?.memberUserIds as string[]) ?? []),
      ...((fixture.entryB?.memberUserIds as string[]) ?? []),
    ];
    if (!memberIds.includes(userId))
      throw new ForbiddenException(
        'Only a participant in this fixture can do that',
      );
  }

  async submitResult(
    fixtureId: string,
    userId: string,
    reporterSets: ReporterSetScore[],
  ) {
    const fixture = await this.loadFixtureContext(fixtureId);
    if (!fixture.entryAId || !fixture.entryBId) {
      throw new BadRequestException(
        'This fixture has no opponent yet (bye or unresolved slot)',
      );
    }
    if (fixture.result)
      throw new BadRequestException(
        'A result has already been submitted for this fixture',
      );
    this.assertParticipant(fixture, userId);

    // Translate the reporter-relative {you, opp} shape (src/store/chat.ts's
    // SetScore — what Stage 4's score_submission message already sends)
    // into the fixture's canonical entryA/entryB-relative storage.
    const reporterIsEntryA = (
      fixture.entryA!.memberUserIds as string[]
    ).includes(userId);
    const sets: SetScore[] = reporterSets.map((s) =>
      reporterIsEntryA ? { a: s.you, b: s.opp } : { a: s.opp, b: s.you },
    );

    const scoringConfig = fixture.stage.competition
      .scoringFormatConfig as unknown as ScoringFormatConfig;
    const validated = validateScore(sets, scoringConfig);
    const winnerEntryId =
      validated.winner === 'a' ? fixture.entryAId : fixture.entryBId;

    await this.prisma.result.create({
      data: {
        fixtureId,
        scoreJson: { sets } as unknown as Prisma.InputJsonValue,
        winnerEntryId,
        reportedByUserId: userId,
      },
    });
    await this.prisma.fixture.update({
      where: { id: fixtureId },
      data: { status: 'played' },
    });

    // Stage 8.9 item 2 — the ladder chat flow's confirm gate lives inline
    // in the chat thread itself (ScoreBubble's "waiting for opponent"
    // strip); the new non-chat Fixtures-list surface has no such thread,
    // so the opponent needs an explicit prompt. Reuses the exact
    // notifications.notify() call shape confirmResult's own loser-notify
    // block already uses below — not a second pathway.
    const opponentEntryId = reporterIsEntryA ? fixture.entryBId : fixture.entryAId;
    const opponentEntry = await this.prisma.entry.findUnique({ where: { id: opponentEntryId! } });
    for (const memberUserId of (opponentEntry?.memberUserIds as string[] | undefined) ?? []) {
      await this.notifications.notify(
        memberUserId,
        'competitions',
        'notif_result_awaiting_confirmation',
        { fixtureId },
      );
    }

    return this.prisma.result.findUniqueOrThrow({ where: { fixtureId } });
  }

  async confirmResult(fixtureId: string, userId: string) {
    const fixture = await this.loadFixtureContext(fixtureId);
    if (!fixture.result)
      throw new BadRequestException(
        'No result has been reported for this fixture yet',
      );
    if (fixture.result.confirmedByUserId)
      throw new BadRequestException('This result is already confirmed');

    const isOrganizer = fixture.stage.competition.createdByUserId === userId;
    if (!isOrganizer) this.assertParticipant(fixture, userId);
    if (fixture.result.reportedByUserId === userId && !isOrganizer) {
      throw new ForbiddenException(
        'The reporting player cannot confirm their own report — the opponent must confirm (or the organizer, to resolve a dispute)',
      );
    }

    await this.prisma.result.update({
      where: { fixtureId },
      data: { confirmedByUserId: userId, disputedAt: null },
    });

    const winnerEntryId = fixture.result.winnerEntryId!;
    const loserEntryId =
      winnerEntryId === fixture.entryAId
        ? fixture.entryBId!
        : fixture.entryAId!;
    const stage = fixture.stage;

    if (stage.type === 'ladder') {
      const ladderRules = stage.config as unknown as LadderRules;
      if (ladderRules.variant === 'challengeSeries') {
        // v2.4 §6 — Challenge Series swaps Ladder's position-swap
        // StandingPolicy for a cumulative points table. That's exactly
        // what recomputePoolStandings already computes (it's stage-type-
        // agnostic — reads Fixture/StandingEntry by stageId, not by
        // StageType), so no new engine code, just a different call.
        await this.standings.recomputePoolStandings(stage.id, {
          pointsPerWin: ladderRules.pointsPerWin ?? 3,
          pointsPerLoss: ladderRules.pointsPerLoss ?? 0,
          tiebreakerOrder: ['headToHead', 'setRatio', 'gameRatio', 'random'],
        });
      } else {
        await this.standings.applyLadderMatchResult(
          stage.id,
          winnerEntryId,
          loserEntryId,
          ladderRules,
        );
      }
    } else if (stage.type === 'bracket') {
      await this.progression.advanceBracketFixture(
        fixtureId,
        winnerEntryId,
        loserEntryId,
      );
    } else if (stage.type === 'pool') {
      await this.standings.recomputePoolStandings(
        stage.id,
        stage.config as unknown as PoolRules,
      );
    }

    const matchResultActivity = await this.activity.create({
      type: 'matchResult',
      payload: {
        fixtureId,
        winnerEntryId,
        loserEntryId,
        scoreJson: fixture.result.scoreJson,
      },
      competitionId: stage.competitionId,
    });
    await this.cardPoster.enqueueIfEligible(matchResultActivity.id);
    // rankingChanged is specifically ladder's rank-movement narrative
    // (v2 §2.1's StandingPolicy) — pool/bracket standings also change on
    // every result, but don't carry the same "you climbed the ladder" beat.
    if (stage.type === 'ladder') {
      await this.activity.create({
        type: 'rankingChanged',
        payload: { fixtureId, winnerEntryId, loserEntryId },
        competitionId: stage.competitionId,
      });
    }

    const loserEntry = await this.prisma.entry.findUniqueOrThrow({
      where: { id: loserEntryId },
    });
    for (const memberUserId of loserEntry.memberUserIds as string[]) {
      if (memberUserId === userId) continue; // the confirmer already knows
      await this.notifications.notify(
        memberUserId,
        'competitions',
        'notif_match_result_confirmed',
        { fixtureId, winnerEntryId },
      );
    }

    return this.prisma.result.findUniqueOrThrow({ where: { fixtureId } });
  }

  async disputeResult(fixtureId: string, userId: string) {
    const fixture = await this.loadFixtureContext(fixtureId);
    if (!fixture.result)
      throw new BadRequestException(
        'No result has been reported for this fixture yet',
      );
    this.assertParticipant(fixture, userId);

    await this.prisma.result.update({
      where: { fixtureId },
      data: { disputedAt: new Date() },
    });

    // Stage 8.9 item 2 — `disputedAt` previously had zero consumers (the
    // same "organizerReview" pattern Ladder's noShowPolicy already used
    // as a documented no-op). The organizer's override action
    // (organizerOverride, below) is the real consumer now; this is what
    // tells them a dispute is waiting.
    await this.notifications.notify(
      fixture.stage.competition.createdByUserId,
      'competitions',
      'notif_result_disputed',
      { fixtureId },
    );
    return this.prisma.result.findUniqueOrThrow({ where: { fixtureId } });
  }
}
