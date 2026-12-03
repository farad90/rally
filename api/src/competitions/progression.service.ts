import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma, StageType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { nextPowerOfTwo, nextSlot } from './engine/bracket-seeding';
import {
  backdrawEntryFor,
  backdrawNextSlot,
  buildBackdrawShape,
} from './engine/backdraw';
import { computeBoxRollover } from './engine/box-rollover';
import {
  seedAdjacentGroupWinners,
  seedGroupQualifiers,
} from './engine/group-qualifiers';
import {
  BracketRules,
  CompassDirection,
  defaultBracketRules,
} from './format-rules/bracket-rules';
import { BoxLeagueRules } from './format-rules/box-league-rules';
import { LadderRules, PoolRules } from './format-rules/resolve';
import { TeamRules } from './format-rules/team-rules';
import { SeedingService } from './seeding.service';
import { StandingsService } from './standings.service';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';

/** What a Box League box Stage's `config` JSON carries beyond
 *  BoxLeagueRules itself — same zero-migration bookkeeping pattern as
 *  BracketStageConfig below. */
interface BoxStageConfig extends BoxLeagueRules {
  boxIndex: number;
  boxLeague: true;
  cycleNumber: number;
}

/** What a bracket-family Stage's `config` JSON carries beyond BracketRules
 *  itself — Stage 8.8's routing metadata, never a new Prisma column (see
 *  the plan's "zero migrations" note). `bracketSection` is the one field
 *  every routing decision dispatches on — never `formatType`/`variant`. */
interface BracketStageConfig extends BracketRules {
  drawSize: number;
  bracketSection?:
    | 'winners'
    | 'losers'
    | 'final'
    | 'main'
    | 'backdraw'
    | 'compass'
    | 'qualifying';
  backdrawFeedRounds?: number[];
  compassChain?: CompassDirection[];
  compassChainIndex?: number;
  compassDirection?: CompassDirection;
}

/**
 * ProgressionRule evaluation (v2 §2.1) — routes entries between stages/
 * positions once a fixture or stage resolves. Bracket advancement is
 * computed here directly from round/fixture order (the same math used for
 * round-1 byes at seed time); "ladder ends in a top-N knockout" and "pool
 * top-N advance to knockout" are both literally `ProgressionRule: top-N ->
 * new bracket Stage` — composition the engine already supports, no new
 * code per format (v2 §2.2's own extensibility claim).
 */
@Injectable()
export class ProgressionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seeding: SeedingService,
    private readonly standings: StandingsService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Call after a bracket fixture's result is confirmed. Dispatches purely
   * on the fixture's Stage's `bracketSection` (never on `formatType`/
   * `variant` — stage 8.8's A-shared grep guard): undefined/no section is
   * the pre-8.8 plain single-elimination case (Single Elim, Team's bracket
   * structure, Mini Tournament preset) — winner-only advance, unchanged
   * behavior. The variant-aware sections below are new in stage 8.8.
   */
  async advanceBracketFixture(
    fixtureId: string,
    winnerEntryId: string,
    loserEntryId: string,
  ) {
    const fixture = await this.prisma.fixture.findUniqueOrThrow({
      where: { id: fixtureId },
      include: { stage: true },
    });
    if (fixture.round == null) return;
    const config = fixture.stage.config as unknown as BracketStageConfig;
    const section = config.bracketSection;

    if (section === 'losers' || section === 'backdraw') {
      await this.advanceWithinBackdraw(fixture, winnerEntryId, config, section);
      return;
    }
    if (section === 'final') {
      await this.resolveGrandFinal(fixture, winnerEntryId, config);
      return;
    }

    // 'winners' / 'main' / 'compass' / undefined all advance the winner
    // within their own stage the same way (standard bracket round-to-round).
    await this.advanceWithinStage(
      fixture.stageId,
      fixture.round,
      winnerEntryId,
      fixtureId,
    );

    if (section === 'winners' || section === 'main') {
      await this.routeLoserIntoBackdrawStage(
        fixture,
        loserEntryId,
        config,
        section === 'winners' ? 'losers' : 'backdraw',
      );
    }
    if (section === 'compass' && fixture.round === 1) {
      await this.maybeSpawnNextCompassDirection(fixture.stageId);
    }
  }

  /** Kept as a thin back-compat alias — `ResultsService` now calls
   *  `advanceBracketFixture` with both winner and loser; nothing else
   *  references this name. */
  async advanceBracketWinner(fixtureId: string, winnerEntryId: string) {
    const fixture = await this.prisma.fixture.findUniqueOrThrow({
      where: { id: fixtureId },
    });
    const loserEntryId =
      winnerEntryId === fixture.entryAId ? fixture.entryBId : fixture.entryAId;
    await this.advanceBracketFixture(
      fixtureId,
      winnerEntryId,
      loserEntryId ?? '',
    );
  }

  /** Standard round-to-round advance within a single bracket stage —
   *  unchanged from the pre-8.8 implementation, just extracted so every
   *  `bracketSection` that behaves like a plain single-elim round
   *  (winners/main/compass/undefined) can share it. Needs the fixture id
   *  to locate its position within the round, since match order is
   *  `createdAt asc`, not a stored index. */
  private async advanceWithinStage(
    stageId: string,
    round: number,
    winnerEntryId: string,
    fixtureId: string,
  ) {
    // parentFixtureId: null — Team ties' nested rubber Fixtures live on
    // this same stageId with their own round numbering (rubberIndex,
    // 1/2/3...) which collides with tie round numbers; excluding child
    // fixtures here is what keeps a rubber's own round-to-round math from
    // ever being mistaken for a tie's (stage 8.9 fix — rubbers never
    // reached a confirmed result before this stage, so this path was
    // never actually exercised for Team).
    const roundFixtures = await this.prisma.fixture.findMany({
      where: { stageId, round, parentFixtureId: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const matchIndex = roundFixtures.findIndex((f) => f.id === fixtureId);
    if (matchIndex === -1) return;

    const nextRoundFixtures = await this.prisma.fixture.findMany({
      where: { stageId, round: round + 1, parentFixtureId: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    if (nextRoundFixtures.length === 0) return; // this round was the final

    const { nextMatchIndex, slot } = nextSlot(matchIndex);
    const nextFixture = nextRoundFixtures[nextMatchIndex];
    if (!nextFixture) return;

    await this.prisma.fixture.update({
      where: { id: nextFixture.id },
      data:
        slot === 'A'
          ? { entryAId: winnerEntryId }
          : { entryBId: winnerEntryId },
    });
  }

  /** Where the loser of winners/main-stage round `wbRound`, match
   *  `matchIndex` enters the paired losers/backdraw stage. */
  private async routeLoserIntoBackdrawStage(
    fixture: {
      id: string;
      stageId: string;
      round: number | null;
      stage: { competitionId: string };
    },
    loserEntryId: string,
    config: BracketStageConfig,
    targetSection: 'losers' | 'backdraw',
  ) {
    if (fixture.round == null) return;
    const roundFixtures = await this.prisma.fixture.findMany({
      where: {
        stageId: fixture.stageId,
        round: fixture.round,
        parentFixtureId: null,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const matchIndex = roundFixtures.findIndex((f) => f.id === fixture.id);
    if (matchIndex === -1) return;

    const shape = buildBackdrawShape(
      config.drawSize,
      config.backdrawFeedRounds ?? [],
    );
    const entry = backdrawEntryFor(shape, fixture.round, matchIndex);
    if (!entry) return; // this round isn't configured as a feed source

    const stages = await this.prisma.stage.findMany({
      where: { competitionId: fixture.stage.competitionId },
    });
    const targetStage = stages.find(
      (s) =>
        (s.config as unknown as BracketStageConfig).bracketSection ===
        targetSection,
    );
    if (!targetStage) return;

    const targetRoundFixtures = await this.prisma.fixture.findMany({
      where: {
        stageId: targetStage.id,
        round: entry.round,
        parentFixtureId: null,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const target = targetRoundFixtures[entry.matchIndex];
    if (!target) return;
    await this.prisma.fixture.update({
      where: { id: target.id },
      data:
        entry.slot === 'A'
          ? { entryAId: loserEntryId }
          : { entryBId: loserEntryId },
    });

    if (targetSection === 'losers') {
      await this.maybeCreateGrandFinal(fixture.stage.competitionId);
    }
  }

  /** Advances a winner within the losers (DE) or backdraw
   *  (Consolation/Feed-in) stage itself, via the same backdraw shape. */
  private async advanceWithinBackdraw(
    fixture: {
      id: string;
      stageId: string;
      round: number | null;
      stage: { competitionId: string; config: unknown };
    },
    winnerEntryId: string,
    config: BracketStageConfig,
    section: 'losers' | 'backdraw',
  ) {
    if (fixture.round == null) return;
    const roundFixtures = await this.prisma.fixture.findMany({
      where: {
        stageId: fixture.stageId,
        round: fixture.round,
        parentFixtureId: null,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const matchIndex = roundFixtures.findIndex((f) => f.id === fixture.id);
    if (matchIndex === -1) return;

    const shape = buildBackdrawShape(
      config.drawSize,
      config.backdrawFeedRounds ?? [],
    );
    const next = backdrawNextSlot(shape, fixture.round, matchIndex);
    if (!next) {
      // This was the backdraw's own final — for Double Elimination that's
      // the losers-bracket champion, which may now be ready to meet the
      // winners-bracket champion in the grand final. Consolation/Feed-in's
      // backdraw champion is a standalone placement — nothing merges.
      if (section === 'losers') {
        await this.maybeCreateGrandFinal(fixture.stage.competitionId);
      }
      return;
    }

    const nextRoundFixtures = await this.prisma.fixture.findMany({
      where: {
        stageId: fixture.stageId,
        round: next.round,
        parentFixtureId: null,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const target = nextRoundFixtures[next.matchIndex];
    if (!target) return;
    await this.prisma.fixture.update({
      where: { id: target.id },
      data:
        next.slot === 'A'
          ? { entryAId: winnerEntryId }
          : { entryBId: winnerEntryId },
    });
  }

  /** Once both a winners-bracket and a losers-bracket champion exist for a
   *  Double Elimination competition, creates the grand-final stage — order
   *  2, `bracketSection: 'final'`, entryA = winners champion, entryB =
   *  losers champion. Idempotent (checked via `alreadyExists`). */
  private async maybeCreateGrandFinal(competitionId: string) {
    const stages = await this.prisma.stage.findMany({
      where: { competitionId },
      include: { fixtures: { include: { result: true } } },
    });
    const winnersStage = stages.find(
      (s) =>
        (s.config as unknown as BracketStageConfig).bracketSection ===
        'winners',
    );
    const losersStage = stages.find(
      (s) =>
        (s.config as unknown as BracketStageConfig).bracketSection === 'losers',
    );
    if (!winnersStage || !losersStage) return;
    const alreadyExists = stages.some(
      (s) =>
        (s.config as unknown as BracketStageConfig).bracketSection === 'final',
    );
    if (alreadyExists) return;

    const championOf = (stage: (typeof stages)[number]) => {
      const rounds = stage.fixtures
        .map((f) => f.round)
        .filter((r): r is number => r != null);
      if (rounds.length === 0) return null;
      const finalRound = Math.max(...rounds);
      const finalFixture = stage.fixtures.find((f) => f.round === finalRound);
      return finalFixture?.result?.confirmedByUserId
        ? finalFixture.result.winnerEntryId
        : null;
    };

    const winnersChampion = championOf(winnersStage);
    const losersChampion = championOf(losersStage);
    if (!winnersChampion || !losersChampion) return;

    const config = winnersStage.config as unknown as BracketStageConfig;
    const finalStage = await this.prisma.stage.create({
      data: {
        competitionId,
        type: 'bracket',
        order: 2,
        config: {
          ...config,
          bracketSection: 'final',
        },
      },
    });
    await this.prisma.fixture.create({
      data: {
        stageId: finalStage.id,
        round: 1,
        entryAId: winnersChampion,
        entryBId: losersChampion,
        status: 'pending',
      },
    });
  }

  /** Grand-final confirm handler. `finalFixture.round === 1` is the first
   *  meeting; entryA is always the winners-bracket side (set that way at
   *  creation). If the losers-side finalist (entryB) wins and
   *  `bracketResetOnFinal` is true, creates the reset match (round 2) —
   *  which always decides the event regardless of its own outcome, so a
   *  round-2 confirm here is a no-op beyond having already advanced. */
  private async resolveGrandFinal(
    finalFixture: {
      id: string;
      stageId: string;
      round: number | null;
      entryAId: string | null;
    },
    winnerEntryId: string,
    config: BracketStageConfig,
  ) {
    if (finalFixture.round !== 1) return;
    const winnersSideWon = winnerEntryId === finalFixture.entryAId;
    if (winnersSideWon || !config.bracketResetOnFinal) return;

    const existingReset = await this.prisma.fixture.count({
      where: { stageId: finalFixture.stageId, round: 2 },
    });
    if (existingReset > 0) return;

    const original = await this.prisma.fixture.findUniqueOrThrow({
      where: { id: finalFixture.id },
    });
    await this.prisma.fixture.create({
      data: {
        stageId: finalFixture.stageId,
        round: 2,
        entryAId: original.entryAId,
        entryBId: original.entryBId,
        status: 'pending',
      },
    });
  }

  /** Compass chain — once a direction's round 1 is fully resolved
   *  (confirmed or walkover), spawns the next configured direction as a
   *  fresh independent single-elim bracket seeded from this round's real
   *  losers (byes produce no loser). Idempotent via `alreadyExists`. */
  private async maybeSpawnNextCompassDirection(stageId: string) {
    const stage = await this.prisma.stage.findUniqueOrThrow({
      where: { id: stageId },
    });
    const config = stage.config as unknown as BracketStageConfig;
    const chain = config.compassChain;
    const idx = config.compassChainIndex;
    if (!chain || idx == null || idx + 1 >= chain.length) return;

    const round1 = await this.prisma.fixture.findMany({
      where: { stageId, round: 1 },
      include: { result: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const allResolved = round1.every(
      (f) => f.status === 'walkover' || !!f.result?.confirmedByUserId,
    );
    if (!allResolved) return;

    const stages = await this.prisma.stage.findMany({
      where: { competitionId: stage.competitionId },
    });
    const alreadyExists = stages.some((s) => {
      const c = s.config as unknown as BracketStageConfig;
      return c.bracketSection === 'compass' && c.compassChainIndex === idx + 1;
    });
    if (alreadyExists) return;

    const loserIds = round1
      .filter((f) => f.status !== 'walkover' && f.result)
      .map((f) =>
        f.result!.winnerEntryId === f.entryAId ? f.entryBId! : f.entryAId!,
      )
      .filter((id): id is string => !!id);
    if (loserIds.length === 0) return;

    const loserEntries = await this.prisma.entry.findMany({
      where: { id: { in: loserIds } },
    });
    const orderedIds = [...loserEntries]
      .sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0))
      .map((e) => e.id);
    const drawSize = nextPowerOfTwo(orderedIds.length);
    const nextDirection = chain[idx + 1];

    const nextStage = await this.prisma.stage.create({
      data: {
        competitionId: stage.competitionId,
        type: 'bracket',
        order: idx + 2,
        config: {
          ...config,
          drawSize,
          bracketSection: 'compass',
          compassDirection: nextDirection,
          compassChainIndex: idx + 1,
        },
      },
    });
    await this.seeding.createSingleEliminationShells(
      this.prisma,
      nextStage.id,
      orderedIds,
      drawSize,
      config.byePolicy ?? 'topSeedsFirst',
    );
    await this.prisma.progressionRule.create({
      data: {
        fromStageId: stageId,
        fromCondition: { type: 'round1-losers-chain' },
        toStageId: nextStage.id,
        toAction: 'compassChain',
      },
    });
  }

  /** Copies `entryIds` (in seed order) into a fresh bracket Stage under the same competition. */
  private async createBracketFromEntries(
    competitionId: string,
    order: number,
    sourceEntryIds: string[],
  ) {
    const bracketStage = await this.prisma.stage.create({
      data: {
        competitionId,
        type: 'bracket',
        order,
        config: defaultBracketRules(
          'single',
        ) as unknown as Prisma.InputJsonValue,
      },
    });
    await this.seedEntriesIntoBracketStage(bracketStage.id, sourceEntryIds);
    return bracketStage.id;
  }

  /**
   * Copies `sourceEntryIds` (in seed order) into `bracketStageId` — the
   * entry/fixture-building half of `createBracketFromEntries`, extracted
   * (B5, Roadmap V2) so the SAME logic can populate an existing Stage row
   * too, not only one this method just created. That's exactly what a
   * Custom composition's (v2.4 §7) pre-created `stages[1]` placeholder
   * needs: real entries/fixtures written into the Stage the organizer
   * already composed, not a second brand-new one.
   */
  private async seedEntriesIntoBracketStage(
    bracketStageId: string,
    sourceEntryIds: string[],
  ) {
    const entryIds: string[] = [];
    for (let i = 0; i < sourceEntryIds.length; i++) {
      const original = await this.prisma.entry.findUniqueOrThrow({
        where: { id: sourceEntryIds[i] },
      });
      const copy = await this.prisma.entry.create({
        data: {
          stageId: bracketStageId,
          type: original.type,
          memberUserIds: original.memberUserIds as object,
          guestPlayerIds: original.guestPlayerIds as object,
          seed: i + 1,
          name: original.name,
          rating: original.rating,
        },
      });
      entryIds.push(copy.id);
    }

    const drawSize = 2 ** Math.ceil(Math.log2(Math.max(entryIds.length, 1)));
    // The shared builder also resolves round-1 byes; building the rounds
    // by hand here left a non-power-of-two field stuck on its byes.
    await this.prisma.$transaction((tx) =>
      this.seeding.createSingleEliminationShells(
        tx,
        bracketStageId,
        entryIds,
        drawSize,
        'topSeedsFirst',
      ),
    );
  }

  /**
   * B5 (Roadmap V2) — `CompetitionsService.createCustom` pre-creates every
   * later stage of a Custom composition (v2.4 §7) as an empty placeholder
   * at creation time, linked back to its trigger stage by a
   * `ProgressionRule{toAction: 'customComposition'}`. The generic advance
   * methods below used to have no idea this placeholder existed and always
   * created a brand-new bracket Stage instead — for a Custom competition,
   * that silently orphaned the real placeholder the organizer had already
   * composed (left forever empty) while an unlinked, parallel bracket
   * Stage took its place. This looks the placeholder up so those methods
   * can populate it in place instead of duplicating it.
   */
  private async findCustomPlaceholderStage(fromStageId: string) {
    return this.prisma.progressionRule.findFirst({
      where: { fromStageId, toAction: 'customComposition' },
      include: { toStage: true },
    });
  }

  /**
   * v2.3 §2.5 `endOfCycleFormat: topNKnockout` — organizer-triggered (no
   * automatic cycle-rollover scheduler exists yet, per BACKEND-PROGRESS.md).
   * Creates a new bracket Stage seeded with the ladder's current top N.
   */
  async endLadderCycleWithTopNKnockout(
    ladderStageId: string,
    topN: number,
    userId: string,
  ) {
    const stage = await this.prisma.stage.findUniqueOrThrow({
      where: { id: ladderStageId },
    });
    await this.assertIsOrganizer(stage.competitionId, userId);
    const standings = await this.prisma.standingEntry.findMany({
      where: { stageId: ladderStageId },
      orderBy: { rank: 'asc' },
      take: topN,
    });
    const entryIds = standings.map((s) => s.entryId);

    const placeholder = await this.findCustomPlaceholderStage(ladderStageId);
    if (placeholder) {
      if (placeholder.toStage!.type !== 'bracket') {
        throw new BadRequestException(
          `This stage's Custom composition already links to a '${placeholder.toStage!.type}' stage — this action only knows how to advance into a bracket stage`,
        );
      }
      const bracketStageId = placeholder.toStage!.id;
      await this.seedEntriesIntoBracketStage(bracketStageId, entryIds);
      await this.prisma.progressionRule.update({
        where: { id: placeholder.id },
        data: {
          fromCondition: { type: 'top-n-exit', n: topN },
          toAction: 'topNKnockout',
        },
      });
      return bracketStageId;
    }

    const bracketStageId = await this.createBracketFromEntries(
      stage.competitionId,
      stage.order + 1,
      entryIds,
    );

    await this.prisma.progressionRule.create({
      data: {
        fromStageId: ladderStageId,
        fromCondition: { type: 'top-n-exit', n: topN },
        toStageId: bracketStageId,
        toAction: 'topNKnockout',
      },
    });

    return bracketStageId;
  }

  /**
   * Qualifying round → main draw. Organizer-triggered once every qualifying
   * match has a winner. The main draw is the direct entries (top seeds, in
   * seed order) followed by the qualifiers, so the qualifiers are the lowest
   * seeds and meet the top seeds early, as in a tennis draw.
   */
  async advanceQualifiersToMain(stageId: string, userId: string) {
    const stage = await this.prisma.stage.findUniqueOrThrow({
      where: { id: stageId },
      include: { entries: { orderBy: { seed: 'asc' } } },
    });
    await this.assertIsOrganizer(stage.competitionId, userId);
    const config = stage.config as unknown as BracketStageConfig & {
      playRounds?: number;
    };
    if (config.bracketSection !== 'qualifying' || !config.playRounds) {
      throw new BadRequestException('This stage is not a qualifying round');
    }
    const alreadyDrawn = await this.prisma.progressionRule.count({
      where: { fromStageId: stageId, toAction: 'qualifyingToMain' },
    });
    if (alreadyDrawn > 0) {
      throw new BadRequestException('The main draw has already been drawn');
    }

    const fixtures = await this.prisma.fixture.findMany({
      where: { stageId, parentFixtureId: null },
      include: { result: true },
    });
    const finalRound = fixtures.filter((f) => f.round === config.playRounds);
    if (finalRound.some((f) => !f.result?.winnerEntryId)) {
      throw new BadRequestException(
        'Every qualifying match needs a result before the main draw',
      );
    }
    const seed = new Map(stage.entries.map((e) => [e.id, e.seed ?? 0]));
    const qualifiers = finalRound
      .map((f) => f.result!.winnerEntryId!)
      .sort((a, b) => (seed.get(a) ?? 0) - (seed.get(b) ?? 0));
    const inQualifying = new Set(
      fixtures.flatMap((f) => [f.entryAId, f.entryBId]),
    );
    const direct = stage.entries
      .filter((e) => !inQualifying.has(e.id))
      .map((e) => e.id);

    const mainStageId = await this.createBracketFromEntries(
      stage.competitionId,
      stage.order + 1,
      [...direct, ...qualifiers],
    );
    await this.prisma.progressionRule.create({
      data: {
        fromStageId: stageId,
        fromCondition: { type: 'qualifiers', n: qualifiers.length },
        toStageId: mainStageId,
        toAction: 'qualifyingToMain',
      },
    });
    return mainStageId;
  }

  /**
   * Organizer's choice among entries that are level on points, game
   * difference and every other tiebreaker: `entryIds` goes first-to-last
   * and is stored on the stage, then the table is recomputed.
   */
  async setTieOrder(stageId: string, entryIds: string[], userId: string) {
    const stage = await this.prisma.stage.findUniqueOrThrow({
      where: { id: stageId },
    });
    await this.assertIsOrganizer(stage.competitionId, userId);
    if (stage.type !== 'pool') {
      throw new BadRequestException('Only a group or league stage has a table');
    }
    if (
      !Array.isArray(entryIds) ||
      new Set(entryIds).size !== entryIds.length
    ) {
      throw new BadRequestException(
        'entryIds must be a list of distinct entries',
      );
    }
    const found = await this.prisma.entry.count({
      where: { stageId, id: { in: entryIds } },
    });
    if (found !== entryIds.length) {
      throw new BadRequestException('Every entry must belong to this stage');
    }
    const config = {
      ...((stage.config as Record<string, unknown> | null) ?? {}),
      tieOrder: entryIds,
    };
    await this.prisma.stage.update({
      where: { id: stageId },
      data: { config: config as unknown as Prisma.InputJsonValue },
    });
    await this.standings.recomputePoolStandings(stageId, config as PoolRules);
    return { ok: true };
  }

  /** v2.4 §3.2 Group+Knockout — organizer-triggered once group play is complete. */
  async advancePoolToKnockout(
    poolStageId: string,
    advancingPerGroup: number,
    userId: string,
  ) {
    const stage = await this.prisma.stage.findUniqueOrThrow({
      where: { id: poolStageId },
    });
    await this.assertIsOrganizer(stage.competitionId, userId);
    if (!Number.isInteger(advancingPerGroup) || advancingPerGroup < 1) {
      throw new BadRequestException('advancingPerGroup must be at least 1');
    }
    const drawn = await this.prisma.fixture.count({
      where: {
        stage: { progressionRulesTo: { some: { fromStageId: poolStageId } } },
      },
    });
    if (drawn > 0) {
      throw new BadRequestException('The knockout has already been drawn');
    }
    const standings = await this.prisma.standingEntry.findMany({
      where: { stageId: poolStageId },
      include: { entry: { select: { seed: true } } },
    });

    // Fixtures don't carry an explicit group id in this schema — groups are
    // inferred from who played whom within the pool stage (every pairwise
    // fixture's two entries share a group). Derived from the fixture graph
    // rather than adding a column this phase.
    const fixtures = await this.prisma.fixture.findMany({
      where: { stageId: poolStageId },
    });
    const adjacency = new Map<string, Set<string>>();
    for (const f of fixtures) {
      if (!f.entryAId || !f.entryBId) continue;
      if (!adjacency.has(f.entryAId)) adjacency.set(f.entryAId, new Set());
      if (!adjacency.has(f.entryBId)) adjacency.set(f.entryBId, new Set());
      adjacency.get(f.entryAId)!.add(f.entryBId);
      adjacency.get(f.entryBId)!.add(f.entryAId);
    }

    const visited = new Set<string>();
    const groups: string[][] = [];
    for (const entry of standings) {
      if (visited.has(entry.entryId)) continue;
      const group: string[] = [];
      const queue = [entry.entryId];
      while (queue.length) {
        const id = queue.shift()!;
        if (visited.has(id)) continue;
        visited.add(id);
        group.push(id);
        for (const neighbor of adjacency.get(id) ?? [])
          if (!visited.has(neighbor)) queue.push(neighbor);
      }
      groups.push(group);
    }

    const rankById = new Map(standings.map((s) => [s.entryId, s.rank]));
    // Level on points and game difference at the cut: the organizer chooses
    // (see setTieOrder) before anyone is sent through.
    const tiedFlag = new Map(
      standings.map((s) => [
        s.entryId,
        (s.record as { tied?: boolean } | null)?.tied === true,
      ]),
    );
    const pointsById = new Map(standings.map((s) => [s.entryId, s.points]));
    for (const group of groups) {
      const sorted = [...group].sort(
        (a, b) => rankById.get(a)! - rankById.get(b)!,
      );
      const last = sorted[advancingPerGroup - 1];
      const next = sorted[advancingPerGroup];
      if (
        last &&
        next &&
        tiedFlag.get(last) &&
        tiedFlag.get(next) &&
        pointsById.get(last) === pointsById.get(next)
      ) {
        throw new BadRequestException(
          'Teams are level on points and game difference at the qualifying place — choose who goes through first',
        );
      }
    }
    // Group A is the one holding the top seed, and so on.
    const seedById = new Map(
      standings.map((s) => [s.entryId, s.entry?.seed ?? 0]),
    );
    const firstSeed = (group: string[]) =>
      Math.min(...group.map((id) => seedById.get(id)!));
    const qualifiers = [...groups]
      .sort((a, b) => firstSeed(a) - firstSeed(b))
      .map((group) =>
        [...group]
          .sort((a, b) => rankById.get(a)! - rankById.get(b)!)
          .slice(0, advancingPerGroup),
      );
    let advancing: string[];
    if (
      (stage.config as { knockoutPairing?: string } | null)?.knockoutPairing ===
      'adjacentGroups'
    ) {
      if (advancingPerGroup !== 1) {
        throw new BadRequestException(
          'Pairing neighbouring groups needs exactly one qualifier per group',
        );
      }
      advancing = seedAdjacentGroupWinners(qualifiers.map((g) => g[0]));
    } else {
      advancing = seedGroupQualifiers(qualifiers);
    }

    const placeholder = await this.findCustomPlaceholderStage(poolStageId);
    if (placeholder) {
      if (placeholder.toStage!.type !== 'bracket') {
        throw new BadRequestException(
          `This stage's Custom composition already links to a '${placeholder.toStage!.type}' stage — this action only knows how to advance into a bracket stage`,
        );
      }
      const bracketStageId = placeholder.toStage!.id;
      await this.seedEntriesIntoBracketStage(bracketStageId, advancing);
      await this.prisma.progressionRule.update({
        where: { id: placeholder.id },
        data: {
          fromCondition: { type: 'top-n-exit', n: advancingPerGroup },
          toAction: 'groupKnockout',
        },
      });
      return bracketStageId;
    }

    const bracketStageId = await this.createBracketFromEntries(
      stage.competitionId,
      stage.order + 1,
      advancing,
    );

    await this.prisma.progressionRule.create({
      data: {
        fromStageId: poolStageId,
        fromCondition: { type: 'top-n-exit', n: advancingPerGroup },
        toStageId: bracketStageId,
        toAction: 'groupKnockout',
      },
    });

    return bracketStageId;
  }

  /**
   * Box League cross-cycle rollover (v2.4 §4.2, stage 8.8 A5). Organizer-
   * triggered (manual endpoint below); the scheduled-job variant in
   * `box-rollover/` calls this same method. Computes final standings per
   * box of the current cycle, promotes/relegates between adjacent boxes,
   * and creates the next cycle's box Stages — old Stages are left
   * untouched (archived-by-default, nothing deleted or overwritten).
   *
   * Boxes are ordered top-to-bottom by `boxIndex` (0 = top box). Top box
   * has no promotion target (promotees stay); bottom box has no
   * relegation target (relegatees stay) — handles "first cycle has no
   * rollover source" and "no promotion above the top box" directly. No
   * withdrawal/status concept exists on Entry today (see the plan's
   * scoping note) — every currently-registered Entry is treated as
   * active; uneven box sizes after promote/relegate degrade gracefully
   * via the same box-forming tolerance `seedBoxLeague` already has.
   */
  async closeBoxLeagueCycle(competitionId: string, userId: string) {
    await this.assertIsOrganizer(competitionId, userId);
    return this.closeBoxLeagueCycleSystem(competitionId);
  }

  /**
   * Shared ownership gate for every organizer-only progression endpoint
   * (Stage 9-blocker fix: `end-ladder-cycle`/`advance-to-knockout` used to
   * have no check at all, unlike this method's own pre-existing use here —
   * now the one place that inconsistency is fixed for good). Any logged-in
   * user could otherwise advance/end someone else's competition.
   */
  private async assertIsOrganizer(competitionId: string, userId: string) {
    const competition = await this.prisma.competition.findUniqueOrThrow({
      where: { id: competitionId },
    });
    if (competition.createdByUserId !== userId) {
      throw new ForbiddenException(
        'Only the competition organizer can perform this action',
      );
    }
  }

  /** Same rollover, no organizer check — the scheduled job
   *  (`box-rollover/`) fires on a timer, not on behalf of a specific
   *  request, so there's no `userId` to check against. */
  async closeBoxLeagueCycleSystem(competitionId: string) {
    const allStages = await this.prisma.stage.findMany({
      where: { competitionId },
    });
    const boxStages = allStages.filter(
      (s) => (s.config as unknown as BoxStageConfig).boxLeague === true,
    );
    if (boxStages.length === 0) {
      throw new Error('This competition has no Box League boxes');
    }
    const currentCycle = Math.max(
      ...boxStages.map(
        (s) => (s.config as unknown as BoxStageConfig).cycleNumber,
      ),
    );
    const currentBoxes = boxStages
      .filter(
        (s) =>
          (s.config as unknown as BoxStageConfig).cycleNumber === currentCycle,
      )
      .sort(
        (a, b) =>
          (a.config as unknown as BoxStageConfig).boxIndex -
          (b.config as unknown as BoxStageConfig).boxIndex,
      );

    const rules = currentBoxes[0].config as unknown as BoxStageConfig;

    // Defensive re-check — results should already have kept standings
    // current, but a rollover is a good moment to be sure.
    for (const box of currentBoxes) {
      await this.standings.recomputePoolStandings(box.id, rules);
    }

    const standingsByBox = await Promise.all(
      currentBoxes.map((box) =>
        this.prisma.standingEntry.findMany({
          where: { stageId: box.id, entry: { status: 'active' } },
          orderBy: { rank: 'asc' },
        }),
      ),
    );

    const n = currentBoxes.length;
    // Stage 8.9 — a withdrawn Entry keeps its historical StandingEntry row
    // (never deleted) but is excluded from rollover math here so it's
    // never promoted/relegated into a new cycle's box.
    const boxStandingIds = standingsByBox.map((entries) =>
      entries.map((s) => s.entryId),
    );
    const { nextBoxMembers, promotedOutOf, relegatedOutOf, stayedIn } =
      computeBoxRollover(
        boxStandingIds,
        rules.promoteCount,
        rules.relegateCount,
      );

    const nextCycle = currentCycle + 1;

    return this.prisma.$transaction(async (tx) => {
      const newStageIds: (string | null)[] = [];
      for (let i = 0; i < n; i++) {
        if (nextBoxMembers[i].length === 0) {
          newStageIds.push(null);
          continue;
        }
        const newStageId = await this.seeding.createBoxCycleStage(
          tx,
          competitionId,
          i,
          nextBoxMembers[i],
          rules,
          nextCycle,
        );
        newStageIds.push(newStageId);
      }
      for (let i = 0; i < n; i++) {
        const newStageId = newStageIds[i];
        if (!newStageId) continue;
        await tx.progressionRule.create({
          data: {
            fromStageId: currentBoxes[i].id,
            fromCondition: {
              type: 'box-cycle-rollover',
              promoted: promotedOutOf[i],
              relegated: relegatedOutOf[i],
              stayed: stayedIn[i],
            },
            toStageId: newStageId,
            toAction: 'boxCycleRollover',
          },
        });
      }
      return newStageIds.filter((id): id is string => !!id);
    });
  }

  /**
   * Stage 8.9 — single dispatch point for "a fixture's result is now
   * decided — bring standings/bracket state in line". Extracted from
   * `ResultsService.confirmResult`'s own inline dispatch so there's one
   * implementation shared by a real player-confirmed result, a
   * system-derived Team tie result (`maybeResolveTeamTie`), and a
   * withdrawal-triggered walkover (`awardWalkover`) — never duplicated.
   */
  async applyStageProgression(
    stage: {
      id: string;
      type: StageType;
      config: unknown;
      competitionId: string;
    },
    fixtureId: string,
    winnerEntryId: string,
    loserEntryId: string,
  ) {
    if (stage.type === 'ladder') {
      const ladderRules = stage.config as LadderRules;
      if (ladderRules.variant === 'challengeSeries') {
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
      await this.advanceBracketFixture(fixtureId, winnerEntryId, loserEntryId);
    } else if (stage.type === 'pool') {
      await this.standings.recomputePoolStandings(
        stage.id,
        stage.config as PoolRules,
      );
    }
  }

  /**
   * Team tie-result derivation (v2.4 §5) — once enough rubbers under
   * `tieFixtureId` are decided (confirmed result or walkover) to satisfy
   * `TeamRules.tieDecisionRule`, synthesizes the tie's own `Result` and
   * runs it through `applyStageProgression` exactly like a normal
   * confirmed fixture — no-op if not yet decided. `mostRubbersWon` gets
   * an early-decision shortcut (a clinched majority, even with rubbers
   * unplayed, per the brief's "don't require all rubbers played if
   * already mathematically decided"); `aggregateSets`/`aggregateGames`
   * require every rubber played, since an "already guaranteed" shortcut
   * for those would need to know each rubber's maximum possible remaining
   * sets/games under the scoring format — a documented boundary, not a
   * silently dropped case.
   */
  async maybeResolveTeamTie(tieFixtureId: string) {
    const tie = await this.prisma.fixture.findUniqueOrThrow({
      where: { id: tieFixtureId },
      include: {
        stage: true,
        result: true,
        childFixtures: { include: { result: true } },
      },
    });
    if (tie.result) return; // already decided
    if (!tie.entryAId || !tie.entryBId) return;
    const rules = tie.stage.config as unknown as TeamRules;
    const totalRubbers = tie.childFixtures.length;
    if (totalRubbers === 0) return;
    const decidedRubbers = tie.childFixtures.filter(
      (r) => !!r.result || r.status === 'walkover',
    );

    // Rubber fixtures are always created with the tie's own entryA/entryB
    // orientation (seeding.service.ts's createRubbersForTie) — no
    // reorientation needed when accumulating the tie score.
    let scoreA = 0;
    let scoreB = 0;
    for (const r of decidedRubbers) {
      const winnerId =
        r.result?.winnerEntryId ??
        (r.status === 'walkover' ? (r.entryAId ?? r.entryBId) : null);
      if (winnerId === tie.entryAId) scoreA++;
      else if (winnerId === tie.entryBId) scoreB++;
    }

    let decided = decidedRubbers.length === totalRubbers;
    if (!decided && rules.tieDecisionRule === 'mostRubbersWon') {
      const majority = Math.floor(totalRubbers / 2) + 1;
      decided = scoreA >= majority || scoreB >= majority;
    }
    if (!decided) return;
    if (scoreA === scoreB) return; // fully played but tied — no decisive winner to derive

    const winnerEntryId = scoreA > scoreB ? tie.entryAId : tie.entryBId;
    const loserEntryId =
      winnerEntryId === tie.entryAId ? tie.entryBId : tie.entryAId;

    await this.prisma.result.create({
      data: {
        fixtureId: tie.id,
        scoreJson: {
          rubbers: decidedRubbers.map((r) => ({
            rubberFixtureId: r.id,
            winnerEntryId:
              r.result?.winnerEntryId ??
              (r.status === 'walkover' ? (r.entryAId ?? r.entryBId) : null),
          })),
        },
        winnerEntryId,
      },
    });
    await this.prisma.fixture.update({
      where: { id: tie.id },
      data: { status: 'played' },
    });
    await this.applyStageProgression(
      tie.stage,
      tie.id,
      winnerEntryId,
      loserEntryId,
    );

    // Same matchResult Activity + loser-notify convention
    // ResultsService.confirmResult uses for a normal fixture — fired once
    // here, at the tie level, rather than per rubber (a rubber-level
    // matchResult card would just repeat "Team A defeated Team B" with no
    // new information every rubber; the tie decision is the newsworthy
    // event).
    await this.activity.create({
      type: 'matchResult',
      payload: { fixtureId: tie.id, winnerEntryId, loserEntryId },
      competitionId: tie.stage.competitionId,
    });
    const loserEntry = await this.prisma.entry.findUniqueOrThrow({
      where: { id: loserEntryId },
    });
    for (const memberUserId of loserEntry.memberUserIds as string[]) {
      await this.notifications.notify(
        memberUserId,
        'competitions',
        'notif_match_result_confirmed',
        {
          fixtureId: tie.id,
          winnerEntryId,
          competitionId: tie.stage.competitionId,
        },
      );
    }
  }

  /**
   * Stage 8.9 registration — creates (or reuses, if already decided) a
   * walkover `Result` awarding `winnerEntryId` and runs it through the
   * same progression dispatch a real confirmed result would. Used by
   * registration withdrawal to forfeit a withdrawn entry's undecided
   * fixtures; also the natural primitive any future no-show/timeout
   * automation would reuse (none exists yet — `walkoverPolicy` is still
   * unread outside this method, a documented pre-existing gap).
   */
  async awardWalkover(
    fixtureId: string,
    winnerEntryId: string,
    loserEntryId: string,
  ) {
    const fixture = await this.prisma.fixture.findUniqueOrThrow({
      where: { id: fixtureId },
      include: { stage: true, result: true },
    });
    if (fixture.result) return; // already decided — nothing to overwrite
    await this.prisma.result.create({
      data: {
        fixtureId,
        scoreJson: { walkover: true },
        winnerEntryId,
      },
    });
    await this.prisma.fixture.update({
      where: { id: fixtureId },
      data: { status: 'walkover' },
    });
    if (fixture.parentFixtureId) {
      await this.maybeResolveTeamTie(fixture.parentFixtureId);
    } else {
      await this.applyStageProgression(
        fixture.stage,
        fixtureId,
        winnerEntryId,
        loserEntryId,
      );
    }
  }

  /**
   * Stage 8.9 registration — withdraws `entryId` from `stageId`: any of
   * its currently undecided fixtures (`pending`/`scheduled`, no `Result`
   * yet) are awarded to the opponent via `awardWalkover`. Fixtures the
   * entry already won or lost are left untouched (historical). Ladder has
   * no pre-generated fixtures to walk over — its withdrawal handling
   * (cancelling open challenges, excluding from reach) lives in
   * `RegistrationService`/`ChallengesService` instead, not here.
   */
  async withdrawEntryFixtures(stageId: string, entryId: string) {
    const fixtures = await this.prisma.fixture.findMany({
      where: {
        stageId,
        OR: [{ entryAId: entryId }, { entryBId: entryId }],
        status: { in: ['pending', 'scheduled'] },
        result: null,
      },
    });
    for (const fixture of fixtures) {
      if (!fixture.entryAId || !fixture.entryBId) continue; // no opponent to award to
      const opponentId =
        fixture.entryAId === entryId ? fixture.entryBId : fixture.entryAId;
      await this.awardWalkover(fixture.id, opponentId, entryId);
    }
  }
}
