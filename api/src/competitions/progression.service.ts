import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  buildFirstRoundPairings,
  nextSlot,
  totalRounds,
} from './engine/bracket-seeding';
import { defaultBracketRules } from './format-rules/bracket-rules';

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
  constructor(private readonly prisma: PrismaService) {}

  /** Call after a bracket fixture's result is confirmed — advances the winner into round+1. */
  async advanceBracketWinner(fixtureId: string, winnerEntryId: string) {
    const fixture = await this.prisma.fixture.findUniqueOrThrow({
      where: { id: fixtureId },
    });
    if (fixture.round == null) return;

    const roundFixtures = await this.prisma.fixture.findMany({
      where: { stageId: fixture.stageId, round: fixture.round },
      orderBy: { createdAt: 'asc' },
    });
    const matchIndex = roundFixtures.findIndex((f) => f.id === fixtureId);
    if (matchIndex === -1) return;

    const nextRoundFixtures = await this.prisma.fixture.findMany({
      where: { stageId: fixture.stageId, round: fixture.round + 1 },
      orderBy: { createdAt: 'asc' },
    });
    if (nextRoundFixtures.length === 0) return; // fixture.round was the final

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
    // A resulting bye in the next fixture (both feeders already resolved to
    // one real entry each, one of them from an earlier bye) isn't
    // auto-resolved here — only at initial seeding time. Documented scope
    // boundary in BACKEND-PROGRESS.md; rare for realistic entry counts.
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
}
