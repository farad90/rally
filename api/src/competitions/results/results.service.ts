import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ProgressionService } from '../progression.service';
import { validateScore, SetScore } from '../engine/score-validation';
import { nextSlot } from '../engine/bracket-seeding';

export interface ReporterSetScore {
  you: number;
  opp: number;
  tb?: { you: number; opp: number };
}
import { ScoringFormatConfig } from '../format-rules/scoring-format';
import { ActivityService } from '../../activity/activity.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { TelegramCardPosterService } from '../../notifications/telegram-card-poster';
import { DeadlinesService } from '../deadlines/deadlines.service';

@Injectable()
export class ResultsService {
  constructor(
    private readonly prisma: PrismaService,
    // Stage 8.9 item 2 — standings/bracket dispatch now lives entirely in
    // ProgressionService.applyStageProgression, shared with registration
    // withdrawal's walkover path and Team's tie resolution; this service
    // no longer touches StandingsService directly.
    private readonly progression: ProgressionService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly cardPoster: TelegramCardPosterService,
    private readonly deadlines: DeadlinesService,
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

  /**
   * validateScore() (engine/score-validation.ts) deliberately throws a
   * plain Error, not a NestJS HttpException — it's a pure, framework-free
   * domain module, unit-tested and reusable outside an HTTP context. Left
   * uncaught, Nest's default filter turns any plain Error into an opaque
   * 500 "Internal server error", hiding the real, actionable reason (e.g.
   * "Invalid set score: 7-4") from the client. Both real call sites
   * (submitResult/organizerOverride) route through this instead of calling
   * validateScore directly, so an invalid score is always a clean 400 with
   * the real message — the web client's own score form already validates
   * client-side before submitting, but this is the backstop for anything
   * that reaches the API without going through that (a stale client, a
   * future API consumer, or a client-side validation gap).
   */
  private validateScoreOrThrow(
    sets: SetScore[],
    config: ScoringFormatConfig,
  ): ReturnType<typeof validateScore> {
    try {
      return validateScore(sets, config);
    } catch (e) {
      throw new BadRequestException(
        e instanceof Error ? e.message : 'Invalid score',
      );
    }
  }

  /**
   * v2.4 §1 shared field `resultReportingWindowHours` — the trigger point
   * for organizer-scheduled formats (everything but Ladder/Challenge
   * Series, which get theirs from chat scheduling instead, see
   * `MessagesService.proposeSchedule`). Setting a fixture's schedule here
   * is what starts that clock; `DeadlinesProcessor.applyWalkoverPolicy`
   * is what fires once it elapses.
   */
  async scheduleFixture(
    fixtureId: string,
    organizerUserId: string,
    input: { scheduledAt: Date; venueId?: string; court?: string },
  ) {
    const fixture = await this.loadFixtureContext(fixtureId);
    if (fixture.stage.type === 'ladder') {
      throw new BadRequestException(
        'Ladder fixtures are scheduled by the two players via chat, not by the organizer',
      );
    }
    if (fixture.stage.competition.createdByUserId !== organizerUserId) {
      throw new ForbiddenException(
        'Only the competition organizer can schedule this fixture',
      );
    }
    if (!fixture.entryAId || !fixture.entryBId) {
      throw new BadRequestException(
        'This fixture has no opponent yet (bye or unresolved slot)',
      );
    }
    if (fixture.result?.confirmedByUserId) {
      throw new BadRequestException(
        'This fixture already has a confirmed result',
      );
    }
    if (fixture.status === 'walkover' || fixture.status === 'voided') {
      throw new BadRequestException(
        `This fixture is already ${fixture.status} and can't be scheduled`,
      );
    }

    const updated = await this.prisma.fixture.update({
      where: { id: fixtureId },
      data: {
        scheduledAt: input.scheduledAt,
        venueId: input.venueId,
        court: input.court,
        status: 'scheduled',
      },
    });

    const rules = fixture.stage.config as unknown as {
      resultReportingWindowHours: number;
    };
    const deadline = new Date(
      input.scheduledAt.getTime() +
        rules.resultReportingWindowHours * 3_600_000,
    );
    await this.deadlines.scheduleResultReportingDeadline(fixtureId, deadline);

    // B9 (Roadmap V2) — fixtureScheduled Activity, mirrors
    // challengeAccepted's existing create+notify+cardPoster pattern.
    // Mirrored on the ladder side by MessagesService.proposeSchedule.
    const scheduledActivity = await this.activity.create({
      type: 'fixtureScheduled',
      payload: {
        fixtureId,
        entryAId: fixture.entryAId,
        entryBId: fixture.entryBId,
        scheduledAt: input.scheduledAt.toISOString(),
        venueId: input.venueId,
        court: input.court,
      },
      competitionId: fixture.stage.competitionId,
    });
    await this.cardPoster.enqueueIfEligible(scheduledActivity.id);
    const memberUserIds = [
      ...((fixture.entryA?.memberUserIds as string[]) ?? []),
      ...((fixture.entryB?.memberUserIds as string[]) ?? []),
    ];
    for (const memberUserId of memberUserIds) {
      await this.notifications.notify(
        memberUserId,
        'competitions',
        'notif_fixture_scheduled',
        { fixtureId, competitionId: fixture.stage.competitionId },
      );
    }

    return updated;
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
    const sets: SetScore[] = reporterSets.map((s) => {
      const a = reporterIsEntryA ? s.you : s.opp;
      const b = reporterIsEntryA ? s.opp : s.you;
      if (!s.tb) return { a, b };
      return {
        a,
        b,
        tb: reporterIsEntryA
          ? { a: s.tb.you, b: s.tb.opp }
          : { a: s.tb.opp, b: s.tb.you },
      };
    });

    const scoringConfig = fixture.stage.competition
      .scoringFormatConfig as unknown as ScoringFormatConfig;
    const validated = this.validateScoreOrThrow(sets, scoringConfig);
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
    const opponentEntryId = reporterIsEntryA
      ? fixture.entryBId
      : fixture.entryAId;
    const opponentEntry = await this.prisma.entry.findUnique({
      where: { id: opponentEntryId },
    });
    const opponentUserIds =
      (opponentEntry?.memberUserIds as string[] | undefined) ?? [];
    // An opponent made of guests has nobody to confirm — that falls to the
    // organizer.
    const confirmers = opponentUserIds.length
      ? opponentUserIds
      : [fixture.stage.competition.createdByUserId];
    for (const memberUserId of confirmers) {
      await this.notifications.notify(
        memberUserId,
        'competitions',
        'notif_result_awaiting_confirmation',
        { fixtureId, competitionId: fixture.stage.competitionId },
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

    // Stage 8.9 item 2 — a Team rubber never dispatches bracket/pool
    // progression directly (that's the tie's job, once enough rubbers are
    // decided); it resolves (or doesn't yet) the parent tie instead.
    // Every other fixture keeps its prior behavior exactly, now via the
    // shared ProgressionService.applyStageProgression (extracted stage
    // 8.9 item 1 for registration withdrawal to reuse too — one dispatch
    // implementation, not two).
    if (fixture.parentFixtureId) {
      await this.progression.maybeResolveTeamTie(fixture.parentFixtureId);
      return this.prisma.result.findUniqueOrThrow({ where: { fixtureId } });
    }

    await this.progression.applyStageProgression(
      stage,
      fixtureId,
      winnerEntryId,
      loserEntryId,
    );

    const loserEntry = await this.prisma.entry.findUniqueOrThrow({
      where: { id: loserEntryId },
    });
    await this.publishConfirmedResult({
      stage,
      fixtureId,
      winnerEntryId,
      loserEntryId,
      scoreJson: fixture.result.scoreJson,
      actorUserId: userId,
      notifyUserIds: loserEntry.memberUserIds as string[],
    });

    return this.prisma.result.findUniqueOrThrow({ where: { fixtureId } });
  }

  /** Everything a newly confirmed result announces: the feed/match-history
   *  activity, the ladder's rank narrative, and the players' notifications. */
  private async publishConfirmedResult(input: {
    stage: { type: string; competitionId: string };
    fixtureId: string;
    winnerEntryId: string;
    loserEntryId: string;
    scoreJson: unknown;
    actorUserId: string;
    notifyUserIds: string[];
  }) {
    const { stage, fixtureId, winnerEntryId, loserEntryId } = input;
    const matchResultActivity = await this.activity.create({
      type: 'matchResult',
      payload: {
        fixtureId,
        winnerEntryId,
        loserEntryId,
        scoreJson: input.scoreJson,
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

    for (const memberUserId of input.notifyUserIds) {
      if (memberUserId === input.actorUserId) continue; // already knows
      await this.notifications.notify(
        memberUserId,
        'competitions',
        'notif_match_result_confirmed',
        { fixtureId, winnerEntryId, competitionId: stage.competitionId },
      );
    }
  }

  async disputeResult(fixtureId: string, userId: string) {
    const fixture = await this.loadFixtureContext(fixtureId);
    if (!fixture.result)
      throw new BadRequestException(
        'No result has been reported for this fixture yet',
      );
    this.assertParticipant(fixture, userId);
    // Stage 8.9 item 2 — a result that already confirmed has already
    // propagated forward (standings recomputed, or a bracket round
    // advanced on it). Reversing that cascade is out of this stage's
    // scope, per organizerOverride's own scoped boundary below — so
    // disputing stops being available at the same point overriding would.
    if (fixture.result.confirmedByUserId) {
      throw new BadRequestException(
        'This result is already confirmed and has taken effect — ask the organizer to correct it directly if it needs a fresh result reported',
      );
    }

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
      { fixtureId, competitionId: fixture.stage.competitionId },
    );
    return this.prisma.result.findUniqueOrThrow({ where: { fixtureId } });
  }

  /**
   * Organizer-only result entry — walkovers, no-shows, disputes, and any
   * match involving players without an account — bypassing the two-sided
   * confirm. If the result already took effect this becomes a correction,
   * allowed only while nothing built on it has been played (see
   * `correctResult`). Takes canonical entryA/entryB-relative sets, not
   * reporter-relative `{you,opp}` — there's no "reporter" for an
   * organizer entering a result on someone else's behalf.
   */
  async organizerOverride(
    fixtureId: string,
    organizerUserId: string,
    sets: SetScore[],
  ) {
    const fixture = await this.loadFixtureContext(fixtureId);
    if (fixture.stage.competition.createdByUserId !== organizerUserId) {
      throw new ForbiddenException(
        'Only the competition organizer can override a result',
      );
    }
    if (!fixture.entryAId || !fixture.entryBId) {
      throw new BadRequestException('This fixture has no opponent yet');
    }
    if (fixture.status === 'walkover' && fixture.result) {
      throw new BadRequestException(
        'This fixture was already awarded as a walkover and has taken effect',
      );
    }

    // A result nobody reported or confirmed was derived from a team tie's
    // own matches, and has already taken effect.
    if (
      fixture.result &&
      !fixture.result.reportedByUserId &&
      !fixture.result.confirmedByUserId
    ) {
      throw new BadRequestException(
        'This tie was decided by its individual matches — correct those instead',
      );
    }

    const scoringConfig = fixture.stage.competition
      .scoringFormatConfig as unknown as ScoringFormatConfig;
    const validated = this.validateScoreOrThrow(sets, scoringConfig);
    const winnerEntryId =
      validated.winner === 'a' ? fixture.entryAId : fixture.entryBId;
    const loserEntryId =
      winnerEntryId === fixture.entryAId ? fixture.entryBId : fixture.entryAId;

    if (fixture.result?.confirmedByUserId) {
      await this.correctResult(fixture, organizerUserId, {
        sets,
        winnerEntryId,
        loserEntryId,
      });
      return this.prisma.result.findUniqueOrThrow({ where: { fixtureId } });
    }

    const scoreJson = { sets } as unknown as Prisma.InputJsonValue;
    await this.prisma.result.upsert({
      where: { fixtureId },
      create: {
        fixtureId,
        scoreJson,
        winnerEntryId,
        reportedByUserId: organizerUserId,
        confirmedByUserId: organizerUserId,
      },
      update: {
        scoreJson,
        winnerEntryId,
        confirmedByUserId: organizerUserId,
        disputedAt: null,
      },
    });
    await this.prisma.fixture.update({
      where: { id: fixtureId },
      data: { status: 'played' },
    });

    // Same split as confirmResult: a Team rubber only feeds its tie.
    if (fixture.parentFixtureId) {
      await this.progression.maybeResolveTeamTie(fixture.parentFixtureId);
      return this.prisma.result.findUniqueOrThrow({ where: { fixtureId } });
    }

    await this.progression.applyStageProgression(
      fixture.stage,
      fixtureId,
      winnerEntryId,
      loserEntryId,
    );
    await this.publishConfirmedResult({
      stage: fixture.stage,
      fixtureId,
      winnerEntryId,
      loserEntryId,
      scoreJson,
      actorUserId: organizerUserId,
      notifyUserIds: [
        ...((fixture.entryA?.memberUserIds as string[] | undefined) ?? []),
        ...((fixture.entryB?.memberUserIds as string[] | undefined) ?? []),
      ],
    });

    return this.prisma.result.findUniqueOrThrow({ where: { fixtureId } });
  }

  /**
   * Replaces a result that already took effect. Anything that cannot be
   * rewound safely is refused rather than half-applied.
   */
  private async correctResult(
    fixture: Awaited<ReturnType<typeof this.loadFixtureContext>>,
    organizerUserId: string,
    next: { sets: SetScore[]; winnerEntryId: string; loserEntryId: string },
  ) {
    const stage = fixture.stage;
    await this.assertNextStageNotStarted(stage);

    const winnerChanged = fixture.result!.winnerEntryId !== next.winnerEntryId;
    // The slot in the following round that has to receive the new winner.
    let nextSlotUpdate: { id: string; data: object } | null = null;
    let recompute = false;

    if (fixture.parentFixtureId) {
      if (winnerChanged) {
        const tie = await this.prisma.result.findUnique({
          where: { fixtureId: fixture.parentFixtureId },
        });
        if (tie) {
          throw new BadRequestException(
            'The team tie this match belongs to is already decided — its winner can no longer change',
          );
        }
      }
    } else if (stage.type === 'bracket') {
      if (winnerChanged) {
        nextSlotUpdate = await this.bracketSlotToRewrite(
          fixture,
          next.winnerEntryId,
        );
      }
    } else if (stage.type === 'ladder') {
      const rules = stage.config as unknown as { variant?: string };
      if (rules.variant === 'challengeSeries') {
        recompute = true;
      } else if (winnerChanged) {
        throw new BadRequestException(
          'Ladder positions have already moved on this result — only the score can be corrected, not the winner',
        );
      }
    } else {
      recompute = true; // pool/league/box standings are rebuilt from fixtures
    }

    const scoreJson = { sets: next.sets } as unknown as Prisma.InputJsonValue;
    await this.prisma.$transaction(async (tx) => {
      await tx.result.update({
        where: { fixtureId: fixture.id },
        data: {
          scoreJson,
          winnerEntryId: next.winnerEntryId,
          confirmedByUserId: organizerUserId,
          disputedAt: null,
        },
      });
      if (nextSlotUpdate) {
        await tx.fixture.update({
          where: { id: nextSlotUpdate.id },
          data: nextSlotUpdate.data,
        });
      }
    });

    if (fixture.parentFixtureId) {
      await this.progression.maybeResolveTeamTie(fixture.parentFixtureId);
      return;
    }
    if (recompute) {
      await this.progression.applyStageProgression(
        stage,
        fixture.id,
        next.winnerEntryId,
        next.loserEntryId,
      );
    }

    // Rewrite the published card in place — a correction is not a new match.
    const published = await this.prisma.activity.findMany({
      where: {
        type: 'matchResult',
        payload: { path: ['fixtureId'], equals: fixture.id },
      },
      select: { id: true },
    });
    for (const { id } of published) {
      await this.prisma.activity.update({
        where: { id },
        data: {
          payload: {
            fixtureId: fixture.id,
            winnerEntryId: next.winnerEntryId,
            loserEntryId: next.loserEntryId,
            scoreJson,
          },
        },
      });
    }
  }

  /** Standings that already fed a knockout, or a box cycle that already
   *  rolled over, are history. */
  private async assertNextStageNotStarted(stage: {
    id: string;
    competitionId: string;
    config: unknown;
  }) {
    const downstream = await this.prisma.fixture.count({
      where: {
        stage: { progressionRulesTo: { some: { fromStageId: stage.id } } },
      },
    });
    const cycle = (stage.config as { cycleNumber?: number } | null)
      ?.cycleNumber;
    let laterCycle = false;
    if (cycle !== undefined) {
      const stages = await this.prisma.stage.findMany({
        where: { competitionId: stage.competitionId },
        select: { config: true },
      });
      laterCycle = stages.some(
        (s) =>
          ((s.config as { cycleNumber?: number } | null)?.cycleNumber ?? 0) >
          cycle,
      );
    }
    if (downstream > 0 || laterCycle) {
      throw new BadRequestException(
        'The next stage has already been drawn from these results — they can no longer be corrected',
      );
    }
  }

  /**
   * For a changed winner in a bracket: which next-round slot holds the old
   * one. Only plain single elimination can be rewound; the other variants
   * also route the loser into a second bracket.
   */
  private async bracketSlotToRewrite(
    fixture: Awaited<ReturnType<typeof this.loadFixtureContext>>,
    newWinnerEntryId: string,
  ): Promise<{ id: string; data: object } | null> {
    const section = (fixture.stage.config as { bracketSection?: string })
      .bracketSection;
    if (section && section !== 'qualifying') {
      throw new BadRequestException(
        'In this bracket format only the score can be corrected, not the winner',
      );
    }
    if (fixture.round == null) return null;

    // Same ordering the progression engine uses to place winners.
    const inRound = (round: number) =>
      this.prisma.fixture.findMany({
        where: { stageId: fixture.stageId, round, parentFixtureId: null },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        include: {
          result: true,
          childFixtures: { include: { result: true } },
        },
      });
    const matchIndex = (await inRound(fixture.round)).findIndex(
      (f) => f.id === fixture.id,
    );
    const following = await inRound(fixture.round + 1);
    if (matchIndex === -1 || following.length === 0) return null; // the final

    const { nextMatchIndex, slot } = nextSlot(matchIndex);
    const target = following[nextMatchIndex];
    if (!target) return null;
    if (target.result || target.childFixtures.some((c) => c.result)) {
      throw new BadRequestException(
        'The next match has already been played — this winner can no longer change',
      );
    }
    return {
      id: target.id,
      data:
        slot === 'A'
          ? { entryAId: newWinnerEntryId }
          : { entryBId: newWinnerEntryId },
    };
  }
}
