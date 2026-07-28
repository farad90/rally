import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  buildFirstRoundPairings,
  nextPowerOfTwo,
  nextSlot,
  totalRounds,
} from './engine/bracket-seeding';
import {
  backdrawEntryFor,
  backdrawNextSlot,
  buildBackdrawShape,
} from './engine/backdraw';
import { computeBoxRollover } from './engine/box-rollover';
import {
  BracketRules,
  CompassDirection,
  defaultBracketRules,
} from './format-rules/bracket-rules';
import { BoxLeagueRules } from './format-rules/box-league-rules';
import { SeedingService } from './seeding.service';
import { StandingsService } from './standings.service';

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
    | 'compass';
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
      winnerEntryId === fixture.entryAId
        ? fixture.entryBId
        : fixture.entryAId;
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
    const roundFixtures = await this.prisma.fixture.findMany({
      where: { stageId, round },
      orderBy: { createdAt: 'asc' },
    });
    const matchIndex = roundFixtures.findIndex((f) => f.id === fixtureId);
    if (matchIndex === -1) return;

    const nextRoundFixtures = await this.prisma.fixture.findMany({
      where: { stageId, round: round + 1 },
      orderBy: { createdAt: 'asc' },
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
    fixture: { id: string; stageId: string; round: number | null; stage: { competitionId: string } },
    loserEntryId: string,
    config: BracketStageConfig,
    targetSection: 'losers' | 'backdraw',
  ) {
    if (fixture.round == null) return;
    const roundFixtures = await this.prisma.fixture.findMany({
      where: { stageId: fixture.stageId, round: fixture.round },
      orderBy: { createdAt: 'asc' },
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
      where: { stageId: targetStage.id, round: entry.round },
      orderBy: { createdAt: 'asc' },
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
      where: { stageId: fixture.stageId, round: fixture.round },
      orderBy: { createdAt: 'asc' },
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
      where: { stageId: fixture.stageId, round: next.round },
      orderBy: { createdAt: 'asc' },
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
        (s.config as unknown as BracketStageConfig).bracketSection ===
        'losers',
    );
    if (!winnersStage || !losersStage) return;
    const alreadyExists = stages.some(
      (s) =>
        (s.config as unknown as BracketStageConfig).bracketSection ===
        'final',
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
        } as unknown as Prisma.InputJsonValue,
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
      orderBy: { createdAt: 'asc' },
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
        } as unknown as Prisma.InputJsonValue,
      },
    });
    await this.seeding.createSingleEliminationShells(
      this.prisma as unknown as Prisma.TransactionClient,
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

    const entryIds: string[] = [];
    for (let i = 0; i < sourceEntryIds.length; i++) {
      const original = await this.prisma.entry.findUniqueOrThrow({
        where: { id: sourceEntryIds[i] },
      });
      const copy = await this.prisma.entry.create({
        data: {
          stageId: bracketStage.id,
          type: original.type,
          memberUserIds: original.memberUserIds as object,
          seed: i + 1,
          name: original.name,
          rating: original.rating,
        },
      });
      entryIds.push(copy.id);
    }

    const drawSize = 2 ** Math.ceil(Math.log2(Math.max(entryIds.length, 1)));
    const rounds = totalRounds(drawSize);
    const round1 = buildFirstRoundPairings(entryIds, drawSize, 'topSeedsFirst');
    for (const pairing of round1) {
      await this.prisma.fixture.create({
        data: {
          stageId: bracketStage.id,
          round: 1,
          entryAId: pairing.slotA.entryId,
          entryBId: pairing.slotB.entryId,
          status: 'pending',
        },
      });
    }
    for (let round = 2; round <= rounds; round++) {
      const matches = drawSize / 2 ** round;
      for (let i = 0; i < matches; i++) {
        await this.prisma.fixture.create({
          data: { stageId: bracketStage.id, round, status: 'pending' },
        });
      }
    }

    return bracketStage.id;
  }

  /**
   * v2.3 §2.5 `endOfCycleFormat: topNKnockout` — organizer-triggered (no
   * automatic cycle-rollover scheduler exists yet, per BACKEND-PROGRESS.md).
   * Creates a new bracket Stage seeded with the ladder's current top N.
   */
  async endLadderCycleWithTopNKnockout(ladderStageId: string, topN: number) {
    const stage = await this.prisma.stage.findUniqueOrThrow({
      where: { id: ladderStageId },
    });
    const standings = await this.prisma.standingEntry.findMany({
      where: { stageId: ladderStageId },
      orderBy: { rank: 'asc' },
      take: topN,
    });

    const bracketStageId = await this.createBracketFromEntries(
      stage.competitionId,
      stage.order + 1,
      standings.map((s) => s.entryId),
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

  /** v2.4 §3.2 Group+Knockout — organizer-triggered once group play is complete. */
  async advancePoolToKnockout(poolStageId: string, advancingPerGroup: number) {
    const stage = await this.prisma.stage.findUniqueOrThrow({
      where: { id: poolStageId },
    });
    const standings = await this.prisma.standingEntry.findMany({
      where: { stageId: poolStageId },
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
    const advancing: string[] = [];
    for (const group of groups) {
      const sorted = [...group].sort(
        (a, b) => rankById.get(a)! - rankById.get(b)!,
      );
      advancing.push(...sorted.slice(0, advancingPerGroup));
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
    const competition = await this.prisma.competition.findUniqueOrThrow({
      where: { id: competitionId },
    });
    if (competition.createdByUserId !== userId) {
      throw new ForbiddenException(
        'Only the competition organizer can close a Box League cycle',
      );
    }
    return this.closeBoxLeagueCycleSystem(competitionId);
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
      ...boxStages.map((s) => (s.config as unknown as BoxStageConfig).cycleNumber),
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
          where: { stageId: box.id },
          orderBy: { rank: 'asc' },
        }),
      ),
    );

    const n = currentBoxes.length;
    const boxStandingIds = standingsByBox.map((entries) =>
      entries.map((s) => s.entryId),
    );
    const { nextBoxMembers, promotedOutOf, relegatedOutOf, stayedIn } =
      computeBoxRollover(boxStandingIds, rules.promoteCount, rules.relegateCount);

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
}
