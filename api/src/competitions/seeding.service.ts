import { BadRequestException, Injectable } from '@nestjs/common';
import { EntryType, Prisma, StageType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  BoxLeagueRules,
  BracketRules,
  LadderRules,
  LeagueRules,
  PoolRules,
  TeamRules,
} from './format-rules/resolve';
import {
  buildFirstRoundPairings,
  nextPowerOfTwo,
  nextSlot,
  totalRounds,
} from './engine/bracket-seeding';
import { buildBackdrawShape } from './engine/backdraw';
import { assignGroups, buildRoundRobinPairings } from './engine/round-robin';
import { arrangeManualGroups } from './engine/manual-groups';

export interface EntryInput {
  type: EntryType;
  memberUserIds: string[];
  guestPlayerIds?: string[];
  name?: string;
  rating?: number;
  seed?: number;
  /** Starts in the qualifying round rather than the main draw. */
  qualifying?: boolean;
  /** Group stage: 0-based group index chosen by the organizer. */
  group?: number;
}

/**
 * Turns a Competition's entry list + formatRulesConfig into the initial
 * Stage/Entry/Fixture/StandingEntry rows. One function per Stage type —
 * this is the only place format branches, per the engine's own design
 * principle (v2 §2.1): behavior differences are config-driven, not
 * scattered `if (format === ...)` checks elsewhere in the codebase.
 */
@Injectable()
export class SeedingService {
  constructor(private readonly prisma: PrismaService) {}

  private orderBySeeding(entries: EntryInput[], method: string): EntryInput[] {
    const withIndex = entries.map((e, i) => ({ e, i }));
    switch (method) {
      case 'ratingBased':
        withIndex.sort((a, b) => (b.e.rating ?? 0) - (a.e.rating ?? 0));
        break;
      case 'organizerManualSeed':
        withIndex.sort((a, b) => (a.e.seed ?? a.i) - (b.e.seed ?? b.i));
        break;
      case 'registrationOrder':
        break; // already in the given order
      case 'randomDraw':
      default:
        for (let i = withIndex.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [withIndex[i], withIndex[j]] = [withIndex[j], withIndex[i]];
        }
    }
    return withIndex.map((w) => w.e);
  }

  private async createEntries(
    stageId: string,
    ordered: EntryInput[],
    tx: Prisma.TransactionClient,
  ) {
    const created: Prisma.EntryGetPayload<Record<string, never>>[] = [];
    for (let i = 0; i < ordered.length; i++) {
      const e = ordered[i];
      created.push(
        await tx.entry.create({
          data: {
            stageId,
            type: e.type,
            memberUserIds: e.memberUserIds,
            guestPlayerIds: e.guestPlayerIds ?? [],
            seed: i + 1,
            name: e.name,
            rating: e.rating,
          },
        }),
      );
    }
    return created;
  }

  async seedLadder(
    competitionId: string,
    entries: EntryInput[],
    rules: LadderRules,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const stage = await tx.stage.create({
        data: {
          competitionId,
          type: StageType.ladder,
          order: 0,
          config: rules as unknown as Prisma.InputJsonValue,
        },
      });
      const ordered = this.orderBySeeding(entries, rules.initialSeeding);
      const createdEntries = await this.createEntries(stage.id, ordered, tx);

      for (let i = 0; i < createdEntries.length; i++) {
        await tx.standingEntry.create({
          data: {
            stageId: stage.id,
            entryId: createdEntries[i].id,
            rank: i + 1,
            points: 0,
            record: {},
          },
        });
      }
      return stage.id;
    });
  }

  /**
   * Public dispatcher — every entry point (CompetitionsService.create,
   * createCustom) calls this one method for `formatType: 'bracket'`
   * regardless of variant; variant-specific structure lives entirely here,
   * not as `formatType`/variant branches upstream (stage 8.8 A-shared
   * grep guard). Single Elimination (the default/no-variant case) is
   * unchanged from its Stage 7 shape.
   */
  async seedBracket(
    competitionId: string,
    entries: EntryInput[],
    rules: BracketRules,
  ) {
    if (rules.variant === 'double') {
      return this.prisma.$transaction((tx) =>
        this.seedDoubleElimination(tx, competitionId, entries, rules),
      );
    }
    if (rules.variant === 'compass') {
      return this.prisma.$transaction((tx) =>
        this.seedCompass(tx, competitionId, entries, rules),
      );
    }
    if (rules.variant === 'consolation' || rules.variant === 'feedIn') {
      return this.prisma.$transaction((tx) =>
        this.seedBracketWithBackdraw(tx, competitionId, entries, rules),
      );
    }
    if (rules.qualifiers) {
      return this.prisma.$transaction((tx) =>
        this.seedQualifying(tx, competitionId, entries, rules),
      );
    }
    return this.prisma.$transaction((tx) =>
      this.seedSingleElimination(tx, competitionId, entries, rules),
    );
  }

  /**
   * Full single-elimination draw shell-builder — round-1 pairings +
   * empty shells for every later round + auto-resolved round-1 byes,
   * propagated into round 2. Shared by plain Single Elimination, Double
   * Elimination's winners bracket, each Compass direction, and Consolation/
   * Feed-in's main bracket — the one place this structure is built (stage
   * 8.8's composition-not-duplication design). Public so
   * `ProgressionService` can call it too, for the Compass chain's lazily
   * created direction stages.
   */
  async createSingleEliminationShells(
    tx: Prisma.TransactionClient,
    stageId: string,
    orderedEntryIds: string[],
    drawSize: number,
    byePolicy: 'topSeedsFirst' | 'random',
    /** Stop after this many rounds (a qualifying draw is a knockout cut off
     *  early; its last round's winners are the qualifiers). */
    playRounds?: number,
  ) {
    const rounds = Math.min(totalRounds(drawSize), playRounds ?? Infinity);
    const round1 = buildFirstRoundPairings(
      orderedEntryIds,
      drawSize,
      byePolicy,
    );

    const roundFixtures: Record<
      number,
      { id: string; entryAId: string | null; entryBId: string | null }[]
    > = {};

    // The progression engine finds a match's place in its round by
    // (createdAt, id), so creation order has to be recorded unambiguously —
    // two inserts can otherwise share a millisecond.
    const base = Date.now();
    let sequence = 0;
    const createdAt = () => new Date(base + sequence++);

    roundFixtures[1] = [];
    for (const pairing of round1) {
      const fixture = await tx.fixture.create({
        data: {
          stageId,
          round: 1,
          entryAId: pairing.slotA.entryId,
          entryBId: pairing.slotB.entryId,
          status: 'pending',
          createdAt: createdAt(),
        },
      });
      roundFixtures[1].push(fixture);
    }
    for (let round = 2; round <= rounds; round++) {
      roundFixtures[round] = [];
      const matchesInRound = drawSize / 2 ** round;
      for (let i = 0; i < matchesInRound; i++) {
        const fixture = await tx.fixture.create({
          data: { stageId, round, status: 'pending', createdAt: createdAt() },
        });
        roundFixtures[round].push({
          id: fixture.id,
          entryAId: null,
          entryBId: null,
        });
      }
    }

    for (let i = 0; i < roundFixtures[1].length; i++) {
      const fixture = roundFixtures[1][i];
      const isBye =
        (fixture.entryAId && !fixture.entryBId) ||
        (!fixture.entryAId && fixture.entryBId);
      if (!isBye) continue;
      const winnerEntryId = (fixture.entryAId ?? fixture.entryBId)!;
      await tx.fixture.update({
        where: { id: fixture.id },
        data: { status: 'walkover' },
      });
      await tx.result.create({
        data: {
          fixtureId: fixture.id,
          scoreJson: { walkover: true },
          winnerEntryId,
        },
      });

      if (rounds >= 2) {
        const { nextMatchIndex, slot } = nextSlot(i);
        const nextFixture = roundFixtures[2][nextMatchIndex];
        await tx.fixture.update({
          where: { id: nextFixture.id },
          data:
            slot === 'A'
              ? { entryAId: winnerEntryId }
              : { entryBId: winnerEntryId },
        });
      }
    }

    return roundFixtures;
  }

  /**
   * Single elimination with a qualifying round. Stage 0 holds every entry:
   * the direct entries (no match yet) and the qualifying ones, who play a
   * knockout cut off after `r` rounds, leaving exactly `qualifiers` winners.
   * The main draw is built later by ProgressionService.advanceQualifiersToMain
   * from the direct entries (top seeds) followed by those winners.
   */
  private async seedQualifying(
    tx: Prisma.TransactionClient,
    competitionId: string,
    entries: EntryInput[],
    rules: BracketRules,
  ) {
    const qualifiers = rules.qualifiers!;
    const direct = entries.filter((e) => !e.qualifying);
    const playing = entries.filter((e) => e.qualifying);
    if (
      !Number.isInteger(qualifiers) ||
      qualifiers < 1 ||
      (qualifiers & (qualifiers - 1)) !== 0
    ) {
      throw new BadRequestException(
        'Qualifiers must be a power of two (1, 2, 4, 8...)',
      );
    }
    if (playing.length <= qualifiers) {
      throw new BadRequestException(
        'The qualifying round needs more players than places in the main draw',
      );
    }
    if (direct.length + qualifiers < 2) {
      throw new BadRequestException('The main draw needs at least two places');
    }
    // Fewest rounds that cut the field down to `qualifiers` winners.
    const playRounds = Math.ceil(Math.log2(playing.length / qualifiers));
    const drawSize = qualifiers * 2 ** playRounds;
    const stage = await tx.stage.create({
      data: {
        competitionId,
        type: StageType.bracket,
        order: 0,
        config: {
          ...rules,
          drawSize,
          playRounds,
          bracketSection: 'qualifying',
        },
      },
    });
    const orderedDirect = this.orderBySeeding(direct, rules.seedingMethod);
    const orderedPlaying = this.orderBySeeding(playing, rules.seedingMethod);
    const created = await this.createEntries(
      stage.id,
      [...orderedDirect, ...orderedPlaying],
      tx,
    );
    await this.createSingleEliminationShells(
      tx,
      stage.id,
      created.slice(orderedDirect.length).map((e) => e.id),
      drawSize,
      rules.byePolicy,
      playRounds,
    );
    return stage.id;
  }

  private async seedSingleElimination(
    tx: Prisma.TransactionClient,
    competitionId: string,
    entries: EntryInput[],
    rules: BracketRules,
  ) {
    const drawSize = rules.drawSize ?? nextPowerOfTwo(entries.length);
    const stage = await tx.stage.create({
      data: {
        competitionId,
        type: StageType.bracket,
        order: 0,
        config: { ...rules, drawSize },
      },
    });
    const ordered = this.orderBySeeding(entries, rules.seedingMethod);
    const createdEntries = await this.createEntries(stage.id, ordered, tx);
    const orderedIds = createdEntries.map((e) => e.id);
    await this.createSingleEliminationShells(
      tx,
      stage.id,
      orderedIds,
      drawSize,
      rules.byePolicy,
    );
    return stage.id;
  }

  /**
   * Double Elimination (v2.4 §2.2). Two stages up front — `winners`
   * (order 0, a normal single-elim draw) and `losers` (order 1, shaped by
   * the shared backdraw construction with EVERY winners round as a feed
   * source, which is exactly what makes it a full double-elim losers
   * bracket — see engine/backdraw.ts's header comment). Entries are
   * created once, under the winners stage; losers-stage fixtures
   * reference those same Entry rows directly (no copies) — the detail
   * viewer and any competition-wide entry lookup must search across all
   * of a competition's stages, not assume a fixture's entries live on its
   * own stage. The grand final stage is NOT created here — it depends on
   * both brackets resolving, so `ProgressionService` creates it on demand.
   */
  private async seedDoubleElimination(
    tx: Prisma.TransactionClient,
    competitionId: string,
    entries: EntryInput[],
    rules: BracketRules,
  ) {
    const drawSize = rules.drawSize ?? nextPowerOfTwo(entries.length);
    const winnersRounds = totalRounds(drawSize);
    const feedRounds = Array.from({ length: winnersRounds }, (_, i) => i + 1);

    const winnersStage = await tx.stage.create({
      data: {
        competitionId,
        type: StageType.bracket,
        order: 0,
        config: {
          ...rules,
          drawSize,
          bracketSection: 'winners',
          backdrawFeedRounds: feedRounds,
        },
      },
    });
    const ordered = this.orderBySeeding(entries, rules.seedingMethod);
    const createdEntries = await this.createEntries(
      winnersStage.id,
      ordered,
      tx,
    );
    const orderedIds = createdEntries.map((e) => e.id);
    await this.createSingleEliminationShells(
      tx,
      winnersStage.id,
      orderedIds,
      drawSize,
      rules.byePolicy,
    );

    const losersStage = await tx.stage.create({
      data: {
        competitionId,
        type: StageType.bracket,
        order: 1,
        config: {
          ...rules,
          drawSize,
          bracketSection: 'losers',
          backdrawFeedRounds: feedRounds,
        },
      },
    });
    const shape = buildBackdrawShape(drawSize, feedRounds);
    for (const r of shape) {
      for (let i = 0; i < r.matches; i++) {
        await tx.fixture.create({
          data: { stageId: losersStage.id, round: r.round, status: 'pending' },
        });
      }
    }
    // Round-1 byes in the winners bracket produce no loser (a bye isn't a
    // loss) — nothing to route into the losers bracket for those matches;
    // no special handling needed here beyond the shell creation above.

    return winnersStage.id;
  }

  /**
   * Compass Draw (v2.4 §2.3). A CHAIN, not a hub — East is the main
   * bracket; each subsequent *configured* direction (in the order given
   * by `compassDirections`, East forced first if present) is a fresh,
   * independent single-elim bracket seeded only from the round-1 losers
   * of the *previous* direction in the chain. Only East is seeded here;
   * later directions are created lazily by `ProgressionService` once
   * their feed direction's round-1 losers are fully known — same
   * "shells now, fill as results confirm" posture as every other bracket
   * variant. Chain metadata (`compassChain`/`compassChainIndex`) lives on
   * each direction stage's config so ProgressionService can resolve "what
   * comes next" without re-reading the creation DTO.
   */
  private async seedCompass(
    tx: Prisma.TransactionClient,
    competitionId: string,
    entries: EntryInput[],
    rules: BracketRules,
  ) {
    const configured =
      rules.compassDirections && rules.compassDirections.length
        ? rules.compassDirections
        : (['East', 'West'] as const);
    const chain = configured.includes('East')
      ? ['East', ...configured.filter((d) => d !== 'East')]
      : [...configured];

    const drawSize = rules.drawSize ?? nextPowerOfTwo(entries.length);
    const eastStage = await tx.stage.create({
      data: {
        competitionId,
        type: StageType.bracket,
        order: 0,
        config: {
          ...rules,
          drawSize,
          bracketSection: 'compass',
          compassDirection: chain[0],
          compassChain: chain,
          compassChainIndex: 0,
        },
      },
    });
    const ordered = this.orderBySeeding(entries, rules.seedingMethod);
    const createdEntries = await this.createEntries(eastStage.id, ordered, tx);
    const orderedIds = createdEntries.map((e) => e.id);
    await this.createSingleEliminationShells(
      tx,
      eastStage.id,
      orderedIds,
      drawSize,
      rules.byePolicy,
    );

    return eastStage.id;
  }

  /**
   * Consolation Draw and Feed-in Draw (v2.4 §2.4/§2.5) — the same
   * mechanism at different feed-round configs: one `main` bracket (order
   * 0, a normal single-elim draw) plus one `backdraw` stage (order 1)
   * shaped by the shared backdraw construction, fed from
   * `consolationEntryRounds` (default `[1]`, degenerates to a plain
   * bracket) or `feedInRounds` (default `[1,2]`, the staggered case).
   * Unlike Double Elimination, the backdraw's own champion is a separate
   * placement — it never merges back into a grand final with the main
   * bracket's winner.
   */
  private async seedBracketWithBackdraw(
    tx: Prisma.TransactionClient,
    competitionId: string,
    entries: EntryInput[],
    rules: BracketRules,
  ) {
    const drawSize = rules.drawSize ?? nextPowerOfTwo(entries.length);
    const feedRounds =
      rules.variant === 'feedIn'
        ? (rules.feedInRounds ?? [1, 2])
        : (rules.consolationEntryRounds ?? [1]);

    const mainStage = await tx.stage.create({
      data: {
        competitionId,
        type: StageType.bracket,
        order: 0,
        config: {
          ...rules,
          drawSize,
          bracketSection: 'main',
          backdrawFeedRounds: feedRounds,
        },
      },
    });
    const ordered = this.orderBySeeding(entries, rules.seedingMethod);
    const createdEntries = await this.createEntries(mainStage.id, ordered, tx);
    const orderedIds = createdEntries.map((e) => e.id);
    await this.createSingleEliminationShells(
      tx,
      mainStage.id,
      orderedIds,
      drawSize,
      rules.byePolicy,
    );

    const shape = buildBackdrawShape(drawSize, feedRounds);
    if (shape.length > 0) {
      const backdrawStage = await tx.stage.create({
        data: {
          competitionId,
          type: StageType.bracket,
          order: 1,
          config: {
            ...rules,
            drawSize,
            bracketSection: 'backdraw',
            backdrawFeedRounds: feedRounds,
          },
        },
      });
      for (const r of shape) {
        for (let i = 0; i < r.matches; i++) {
          await tx.fixture.create({
            data: {
              stageId: backdrawStage.id,
              round: r.round,
              status: 'pending',
            },
          });
        }
      }
    }

    return mainStage.id;
  }

  /** Plain all-play-all fixtures for a set of entries within one Stage — shared by seedPool's RR branch, seedLeague, and each box of seedBoxLeague. */
  private async createRoundRobinFixtures(
    tx: Prisma.TransactionClient,
    stageId: string,
    entryIds: string[],
    legs: 'single' | 'double',
  ) {
    const pairings = buildRoundRobinPairings(entryIds, legs);
    for (const p of pairings) {
      await tx.fixture.create({
        data: {
          stageId,
          round: p.round,
          entryAId: p.entryAId,
          entryBId: p.entryBId,
          status: 'pending',
        },
      });
    }
  }

  private async createStandingEntries(
    tx: Prisma.TransactionClient,
    stageId: string,
    entries: { id: string }[],
  ) {
    for (let i = 0; i < entries.length; i++) {
      await tx.standingEntry.create({
        data: {
          stageId,
          entryId: entries[i].id,
          rank: i + 1,
          points: 0,
          record: { wins: 0, losses: 0 },
        },
      });
    }
  }

  async seedPool(
    competitionId: string,
    entries: EntryInput[],
    rules: PoolRules,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const stage = await tx.stage.create({
        data: {
          competitionId,
          type: StageType.pool,
          order: 0,
          config: rules as unknown as Prisma.InputJsonValue,
        },
      });
      // Round Robin has no meaningful "seeding order" beyond Group+Knockout's
      // cross-group placement — pointsPerWin/Loss apply uniformly regardless.
      // A hand-made draw (every entry carries its group) replaces the snake.
      const manual =
        rules.variant === 'groupKnockout' &&
        !!rules.numberOfGroups &&
        entries.some((e) => e.group !== undefined)
          ? arrangeManualGroups(entries, rules.numberOfGroups)
          : null;
      const ordered = manual
        ? manual.ordered
        : rules.variant === 'groupKnockout'
          ? this.orderBySeeding(entries, 'ratingBased')
          : entries;
      const createdEntries = await this.createEntries(stage.id, ordered, tx);
      const orderedIds = createdEntries.map((e) => e.id);

      if (rules.variant === 'groupKnockout' && rules.numberOfGroups) {
        const groups = manual
          ? manual.groups.map((idx) => idx.map((i) => orderedIds[i]))
          : assignGroups(orderedIds, rules.numberOfGroups);
        for (const group of groups) {
          const pairings = buildRoundRobinPairings(group, rules.legs);
          for (const p of pairings) {
            await tx.fixture.create({
              data: {
                stageId: stage.id,
                round: p.round,
                entryAId: p.entryAId,
                entryBId: p.entryBId,
                status: 'pending',
              },
            });
          }
        }
      } else {
        const pairings = buildRoundRobinPairings(orderedIds, rules.legs);
        for (const p of pairings) {
          await tx.fixture.create({
            data: {
              stageId: stage.id,
              round: p.round,
              entryAId: p.entryAId,
              entryBId: p.entryBId,
              status: 'pending',
            },
          });
        }
      }

      for (let i = 0; i < createdEntries.length; i++) {
        await tx.standingEntry.create({
          data: {
            stageId: stage.id,
            entryId: createdEntries[i].id,
            rank: i + 1,
            points: 0,
            record: { wins: 0, losses: 0 },
          },
        });
      }

      return stage.id;
    });
  }

  /** League (season) — v2.4 §4.1. A `pool` Stage under the hood; StandingsService.recomputePoolStandings (already stage-type-agnostic) handles standings unchanged. */
  async seedLeague(
    competitionId: string,
    entries: EntryInput[],
    rules: LeagueRules,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const stage = await tx.stage.create({
        data: {
          competitionId,
          type: StageType.pool,
          order: 0,
          config: rules as unknown as Prisma.InputJsonValue,
        },
      });
      const createdEntries = await this.createEntries(stage.id, entries, tx);
      const orderedIds = createdEntries.map((e) => e.id);
      await this.createRoundRobinFixtures(tx, stage.id, orderedIds, rules.legs);
      await this.createStandingEntries(tx, stage.id, createdEntries);
      return stage.id;
    });
  }

  /**
   * Box League — v2.4 §4.2. One `pool` Stage per box for the current
   * cycle (rating-banded, per the ux doc's own decomposition) — each
   * box's standings are computed by the same unchanged
   * StandingsService.recomputePoolStandings. Cross-cycle promote/relegate
   * rollover is a documented fast-follow (BACKEND-DONE.md), same
   * organizer-triggered-later pattern as Ladder's topNKnockout — this
   * seeds cycle 1 only. Returns the first box's Stage id (used as the
   * competition's `initialStageId`); every box's Stage id is on the
   * returned array for the caller to persist/inspect if needed.
   */
  async seedBoxLeague(
    competitionId: string,
    entries: EntryInput[],
    rules: BoxLeagueRules,
  ): Promise<string[]> {
    return this.prisma.$transaction(async (tx) => {
      const ordered = this.orderBySeeding(entries, 'ratingBased');
      const numberOfBoxes =
        rules.numberOfBoxes ??
        Math.max(1, Math.ceil(ordered.length / rules.boxSize));
      const boxes = assignGroups(
        ordered.map((_, i) => String(i)),
        numberOfBoxes,
      ).map((indices) => indices.map((i) => ordered[Number(i)]));

      const stageIds: string[] = [];
      for (let boxIndex = 0; boxIndex < boxes.length; boxIndex++) {
        const boxEntries = boxes[boxIndex];
        if (boxEntries.length === 0) continue;
        const stage = await tx.stage.create({
          data: {
            competitionId,
            type: StageType.pool,
            order: boxIndex,
            config: {
              ...rules,
              boxIndex,
              boxLeague: true,
              // Stage 8.8 A5 — tags this Stage's cycle generation so
              // ProgressionService.closeBoxLeagueCycle can find "the
              // current cycle's boxes" for a competition without a new
              // Prisma column. Older cycles are never overwritten, just
              // outnumbered by a higher cycleNumber — archived-by-default.
              cycleNumber: 1,
            },
          },
        });
        const createdEntries = await this.createEntries(
          stage.id,
          boxEntries,
          tx,
        );
        const orderedIds = createdEntries.map((e) => e.id);
        await this.createRoundRobinFixtures(
          tx,
          stage.id,
          orderedIds,
          rules.legs,
        );
        await this.createStandingEntries(tx, stage.id, createdEntries);
        stageIds.push(stage.id);
      }
      return stageIds;
    });
  }

  /**
   * Creates one box's Stage for a Box League cycle from a PREVIOUS cycle's
   * Entry ids. Unlike the bracket family (which shares Entry rows across
   * stages), `StandingEntry.entryId` is globally unique — one Entry can
   * only ever have one current StandingEntry row — so each new cycle needs
   * its own Entry copies, exactly the same pattern
   * `ProgressionService.createBracketFromEntries` already uses for
   * Ladder's `topNKnockout` composition. The previous cycle's Entry rows
   * (and their StandingEntry) are left untouched — that's what makes the
   * old cycle's standings still readable/archived.
   */
  async createBoxCycleStage(
    tx: Prisma.TransactionClient,
    competitionId: string,
    boxIndex: number,
    sourceEntryIds: string[],
    rules: BoxLeagueRules,
    cycleNumber: number,
  ) {
    const stage = await tx.stage.create({
      data: {
        competitionId,
        type: StageType.pool,
        order: boxIndex,
        config: {
          ...rules,
          boxIndex,
          boxLeague: true,
          cycleNumber,
        },
      },
    });
    const copiedEntries: { id: string }[] = [];
    for (const sourceId of sourceEntryIds) {
      const original = await tx.entry.findUniqueOrThrow({
        where: { id: sourceId },
      });
      const copy = await tx.entry.create({
        data: {
          stageId: stage.id,
          type: original.type,
          memberUserIds: original.memberUserIds as object,
          guestPlayerIds: original.guestPlayerIds as object,
          seed: original.seed,
          name: original.name,
          rating: original.rating,
        },
      });
      copiedEntries.push(copy);
    }
    const copiedIds = copiedEntries.map((e) => e.id);
    await this.createRoundRobinFixtures(tx, stage.id, copiedIds, rules.legs);
    await this.createStandingEntries(tx, stage.id, copiedEntries);
    return stage.id;
  }

  /**
   * Team Competition — v2.4 §5. `structureType` picks whether ties among
   * teams are paced by a bracket (knockout) or pool (round-robin) — not a
   * new Stage type. Each real tie Fixture gets nested rubber child
   * Fixtures (`parentFixtureId`), per `rules.rubbers` — the schema-ready
   * nesting Stage 7 already shipped, used for the first time here.
   */
  async seedTeam(
    competitionId: string,
    entries: EntryInput[],
    rules: TeamRules,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const stageType =
        rules.structureType === 'pool' ? StageType.pool : StageType.bracket;
      const stage = await tx.stage.create({
        data: {
          competitionId,
          type: stageType,
          order: 0,
          config: rules as unknown as Prisma.InputJsonValue,
        },
      });

      const ordered =
        rules.structureType === 'pool'
          ? entries
          : this.orderBySeeding(entries, 'randomDraw');
      const createdEntries = await this.createEntries(stage.id, ordered, tx);
      const orderedIds = createdEntries.map((e) => e.id);

      let tieFixtures: {
        id: string;
        entryAId: string | null;
        entryBId: string | null;
      }[] = [];

      if (rules.structureType === 'pool') {
        const pairings = buildRoundRobinPairings(orderedIds, 'single');
        for (const p of pairings) {
          const fixture = await tx.fixture.create({
            data: {
              stageId: stage.id,
              round: p.round,
              entryAId: p.entryAId,
              entryBId: p.entryBId,
              status: 'pending',
            },
          });
          tieFixtures.push(fixture);
        }
        await this.createStandingEntries(tx, stage.id, createdEntries);
      } else {
        const drawSize = nextPowerOfTwo(orderedIds.length);
        // Stage 8.9 fix — this used to build round 1 with an inline loop
        // that never auto-resolved byes (unlike every other bracket
        // seeding path), leaving a bye fixture at status 'pending'
        // instead of 'walkover'. That silently broke registration join's
        // bye-fill (it only ever looks for a 'walkover' bye) for any
        // Team bracket with an odd team count. Reusing the shared
        // shell-builder — the same one plain Single Elim/Double Elim's
        // winners bracket/Compass use — fixes it and removes the
        // duplicated pairing logic in one move.
        await this.createSingleEliminationShells(
          tx,
          stage.id,
          orderedIds,
          drawSize,
          'topSeedsFirst',
        );
        const round1Fixtures = await tx.fixture.findMany({
          where: { stageId: stage.id, round: 1 },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
        tieFixtures = round1Fixtures;
      }

      for (const tie of tieFixtures) {
        if (!tie.entryAId || !tie.entryBId) continue; // bye — no rubbers to play
        await this.createRubbersForTie(tx, stage.id, tie, rules);
      }

      return stage.id;
    });
  }

  /** Extracted out of `seedTeam`'s inline loop (stage 8.9) so registration
   *  join-backfill can create a newly-joined team's tie rubbers via the
   *  exact same code, not a re-implementation. `round` is the rubber's
   *  1-based index within the tie — deliberately independent of the tie's
   *  own `round` numbering; every dispatch that reads fixtures by
   *  `{stageId, round}` for bracket/pool progression filters
   *  `parentFixtureId: null` specifically because rubber rounds and tie
   *  rounds share the same numbering space (stage 8.9's bug fix, see
   *  progression.service.ts/standings.service.ts). */
  private async createRubbersForTie(
    tx: Prisma.TransactionClient,
    stageId: string,
    tie: { id: string; entryAId: string | null; entryBId: string | null },
    rules: TeamRules,
  ) {
    if (!tie.entryAId || !tie.entryBId) return;
    let rubberIndex = 0;
    for (const rubber of rules.rubbers) {
      for (let i = 0; i < rubber.count; i++) {
        rubberIndex += 1;
        await tx.fixture.create({
          data: {
            stageId,
            parentFixtureId: tie.id,
            round: rubberIndex,
            entryAId: tie.entryAId,
            entryBId: tie.entryBId,
            status: 'pending',
          },
        });
      }
    }
  }

  /* ==================================================================== */
  /* Stage 8.9 registration — join backfill. `RegistrationService` creates */
  /* the (already-active) `Entry` row itself — entries have no per-stage-  */
  /* type shape difference, only fixtures/standings do — and calls one of  */
  /* these to generate that entry's fixtures/standing per its stage's      */
  /* structural shape. One function per shape: a pool-family stage (RR/    */
  /* League/Box/Swiss/Team-pool — pair the newcomer against every existing */
  /* active entry) or a bracket-family stage (fill an existing bye slot;   */
  /* Team-bracket additionally creates the newly-filled tie's rubbers).    */
  /* Ladder's late-join is StandingsService.insertLateJoinEntry, not here  */
  /* — it has no fixtures to generate at join time (fixtures come from     */
  /* challenges). The same functions serve approval-mode activation and    */
  /* waitlist promotion — both are just "activate this already-created     */
  /* entry later", identical backfill to a plain open join.                */
  /* ==================================================================== */

  /** Pairs `entryId` against every other `active` entry already in a
   *  pool-family stage (RR/League/Box/Swiss/Team-pool) — the join-time
   *  extension of `createRoundRobinFixtures`, scoped to one newcomer
   *  instead of an all-pairs draw. */
  async addEntryToPoolStage(
    stageId: string,
    entryId: string,
    legs: 'single' | 'double',
  ) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.entry.findMany({
        where: { stageId, status: 'active', id: { not: entryId } },
      });
      for (const opponent of existing) {
        await tx.fixture.create({
          data: {
            stageId,
            round: null,
            entryAId: entryId,
            entryBId: opponent.id,
            status: 'pending',
          },
        });
        if (legs === 'double') {
          await tx.fixture.create({
            data: {
              stageId,
              round: null,
              entryAId: opponent.id,
              entryBId: entryId,
              status: 'pending',
            },
          });
        }
      }
      const standingCount = await tx.standingEntry.count({
        where: { stageId },
      });
      await tx.standingEntry.create({
        data: {
          stageId,
          entryId,
          rank: standingCount + 1,
          points: 0,
          record: {},
        },
      });
    });
  }

  /** Team-pool join — same pairing as `addEntryToPoolStage`, plus rubbers
   *  for each newly-created tie via the shared `createRubbersForTie`. */
  async addTeamEntryToPoolStage(
    stageId: string,
    entryId: string,
    rules: TeamRules,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.entry.findMany({
        where: { stageId, status: 'active', id: { not: entryId } },
      });
      for (const opponent of existing) {
        const tie = await tx.fixture.create({
          data: {
            stageId,
            round: null,
            entryAId: entryId,
            entryBId: opponent.id,
            status: 'pending',
          },
        });
        await this.createRubbersForTie(tx, stageId, tie, rules);
      }
      const standingCount = await tx.standingEntry.count({
        where: { stageId },
      });
      await tx.standingEntry.create({
        data: {
          stageId,
          entryId,
          rank: standingCount + 1,
          points: 0,
          record: {},
        },
      });
    });
  }

  /**
   * Finds an unresolved round-1 bye fixture in a bracket-family stage
   * (one null entry slot, `status: 'walkover'`) whose auto-advanced
   * winner hasn't yet played a real match downstream, and fills it with
   * `entryId` — the literal reverse of `createSingleEliminationShells`'s
   * bye-resolution: reverts the fixture to `pending`, deletes its
   * walkover `Result`, and un-propagates the slot it fed into round 2.
   * Returns `false` if no safe bye slot exists (the draw is effectively
   * full — a stated default: bracket draws have no generic "insert a
   * player" operation beyond reclaiming an open bye).
   */
  async fillBracketByeIfAvailable(
    stageId: string,
    entryId: string,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const round1 = await tx.fixture.findMany({
        where: { stageId, round: 1, parentFixtureId: null },
        include: { result: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      const byeIndex = round1.findIndex(
        (f) =>
          f.status === 'walkover' &&
          ((f.entryAId && !f.entryBId) || (!f.entryAId && f.entryBId)),
      );
      if (byeIndex === -1) return false;
      const bye = round1[byeIndex];
      const autoWinnerId = (bye.entryAId ?? bye.entryBId)!;

      const round2 = await tx.fixture.findMany({
        where: { stageId, round: 2, parentFixtureId: null },
        include: { result: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      if (round2.length > 0) {
        const { nextMatchIndex } = nextSlot(byeIndex);
        const downstream = round2[nextMatchIndex];
        if (downstream?.result) return false; // already played for real — unsafe to revert
        if (downstream) {
          await tx.fixture.update({
            where: { id: downstream.id },
            data:
              downstream.entryAId === autoWinnerId
                ? { entryAId: null }
                : downstream.entryBId === autoWinnerId
                  ? { entryBId: null }
                  : {},
          });
        }
      }

      await tx.result.delete({ where: { fixtureId: bye.id } });
      await tx.fixture.update({
        where: { id: bye.id },
        data: {
          status: 'pending',
          entryAId: bye.entryAId ? bye.entryAId : entryId,
          entryBId: bye.entryBId ? bye.entryBId : entryId,
        },
      });
      return true;
    });
  }

  /** Public wrapper around `createRubbersForTie` for a tie that was just
   *  filled by `fillBracketByeIfAvailable` (Team-bracket join) — the
   *  caller (`RegistrationService`) looks the tie fixture up itself since
   *  it needs its id regardless. */
  async createRubbersForExistingTie(
    stageId: string,
    tie: { id: string; entryAId: string | null; entryBId: string | null },
    rules: TeamRules,
  ) {
    await this.prisma.$transaction((tx) =>
      this.createRubbersForTie(tx, stageId, tie, rules),
    );
  }
}
