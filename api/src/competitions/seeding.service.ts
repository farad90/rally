import { Injectable } from '@nestjs/common';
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
import { assignGroups, buildRoundRobinPairings } from './engine/round-robin';

export interface EntryInput {
  type: EntryType;
  memberUserIds: string[];
  name?: string;
  rating?: number;
  seed?: number;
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

  async seedBracket(
    competitionId: string,
    entries: EntryInput[],
    rules: BracketRules,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const stage = await tx.stage.create({
        data: {
          competitionId,
          type: StageType.bracket,
          order: 0,
          config: rules as unknown as Prisma.InputJsonValue,
        },
      });
      const ordered = this.orderBySeeding(entries, rules.seedingMethod);
      const createdEntries = await this.createEntries(stage.id, ordered, tx);

      const drawSize = rules.drawSize ?? nextPowerOfTwo(createdEntries.length);
      const rounds = totalRounds(drawSize);
      const orderedIds = createdEntries.map((e) => e.id);
      const round1 = buildFirstRoundPairings(
        orderedIds,
        drawSize,
        rules.byePolicy,
      );

      // roundFixtures[r][i] = the i-th fixture (draw order) of round r.
      const roundFixtures: Record<
        number,
        { id: string; entryAId: string | null; entryBId: string | null }[]
      > = {};

      roundFixtures[1] = [];
      for (const pairing of round1) {
        const fixture = await tx.fixture.create({
          data: {
            stageId: stage.id,
            round: 1,
            entryAId: pairing.slotA.entryId,
            entryBId: pairing.slotB.entryId,
            status: 'pending',
          },
        });
        roundFixtures[1].push(fixture);
      }
      // Empty shells for rounds 2..N — filled in as earlier rounds resolve
      // (byes below, real results via ProgressionService).
      for (let round = 2; round <= rounds; round++) {
        roundFixtures[round] = [];
        const matchesInRound = drawSize / 2 ** round;
        for (let i = 0; i < matchesInRound; i++) {
          const fixture = await tx.fixture.create({
            data: { stageId: stage.id, round, status: 'pending' },
          });
          roundFixtures[round].push({
            id: fixture.id,
            entryAId: null,
            entryBId: null,
          });
        }
      }

      // Auto-resolve round-1 byes (one real entry vs. an empty slot) and
      // propagate the free winner straight into round 2.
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

      return stage.id;
    });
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
      const ordered =
        rules.variant === 'groupKnockout'
          ? this.orderBySeeding(entries, 'ratingBased')
          : entries;
      const createdEntries = await this.createEntries(stage.id, ordered, tx);
      const orderedIds = createdEntries.map((e) => e.id);

      if (rules.variant === 'groupKnockout' && rules.numberOfGroups) {
        const groups = assignGroups(orderedIds, rules.numberOfGroups);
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
        rules.numberOfBoxes ?? Math.max(1, Math.ceil(ordered.length / rules.boxSize));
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
            } as unknown as Prisma.InputJsonValue,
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

      const tieFixtures: { id: string; entryAId: string | null; entryBId: string | null }[] = [];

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
        const rounds = totalRounds(drawSize);
        const round1 = buildFirstRoundPairings(
          orderedIds,
          drawSize,
          'topSeedsFirst',
        );
        const round1Fixtures: typeof tieFixtures = [];
        for (const pairing of round1) {
          const fixture = await tx.fixture.create({
            data: {
              stageId: stage.id,
              round: 1,
              entryAId: pairing.slotA.entryId,
              entryBId: pairing.slotB.entryId,
              status: 'pending',
            },
          });
          round1Fixtures.push(fixture);
          tieFixtures.push(fixture);
        }
        // Empty shells for later rounds — populated by ProgressionService
        // as earlier ties resolve, same as seedBracket. Rubbers for these
        // are created lazily once each shell's two teams are known (a
        // documented fast-follow — out of scope this phase, see
        // BACKEND-DONE.md).
        for (let round = 2; round <= rounds; round++) {
          const matchesInRound = drawSize / 2 ** round;
          for (let i = 0; i < matchesInRound; i++) {
            await tx.fixture.create({
              data: { stageId: stage.id, round, status: 'pending' },
            });
          }
        }
        void round1Fixtures; // kept for clarity/order; tieFixtures is what we iterate below
      }

      for (const tie of tieFixtures) {
        if (!tie.entryAId || !tie.entryBId) continue; // bye — no rubbers to play
        let rubberIndex = 0;
        for (const rubber of rules.rubbers) {
          for (let i = 0; i < rubber.count; i++) {
            rubberIndex += 1;
            await tx.fixture.create({
              data: {
                stageId: stage.id,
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

      return stage.id;
    });
  }
}
