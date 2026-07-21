import { Injectable } from '@nestjs/common';
import { EntryType, Prisma, StageType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BracketRules, LadderRules, PoolRules } from './format-rules/resolve';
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
}
