import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { applyLadderResult } from './engine/ladder-standing-policy';
import { LadderRules, PoolRules, Tiebreaker } from './format-rules/resolve';

interface PoolRecord {
  wins: number;
  losses: number;
  setsFor: number;
  setsAgainst: number;
  gamesFor: number;
  gamesAgainst: number;
  headToHead: Record<string, 'win' | 'loss'>;
}

/**
 * StandingPolicy (v2 §2.1) — how a stage orders its entries. Ladder uses
 * `resultUpdateMode` (swap/cascade, v2.3 §2.3); pools use a points table +
 * `tiebreakerOrder` (v2.4 §3.1). One function per policy type — the only
 * place format branches, per the engine's design principle.
 */
@Injectable()
export class StandingsService {
  constructor(private readonly prisma: PrismaService) {}

  async applyLadderMatchResult(
    stageId: string,
    winnerEntryId: string,
    loserEntryId: string,
    rules: LadderRules,
  ) {
    const standings = await this.prisma.standingEntry.findMany({
      where: { stageId },
      orderBy: { rank: 'asc' },
    });
    const order = standings.map((s) => s.entryId);
    const nextOrder = applyLadderResult(
      order,
      winnerEntryId,
      loserEntryId,
      rules.resultUpdateMode,
    );

    for (let i = 0; i < nextOrder.length; i++) {
      const entryId = nextOrder[i];
      const rank = i + 1;
      const existing = standings.find((s) => s.entryId === entryId)!;
      if (existing.rank !== rank) {
        await this.prisma.standingEntry.update({
          where: { id: existing.id },
          data: { rank },
        });
      }
    }
  }

  async recomputePoolStandings(
    stageId: string,
    rules: Pick<
      PoolRules,
      'pointsPerWin' | 'pointsPerLoss' | 'tiebreakerOrder'
    >,
  ) {
    const fixtures = await this.prisma.fixture.findMany({
      where: { stageId, status: { in: ['played', 'walkover'] } },
      include: { result: true },
    });
    const standings = await this.prisma.standingEntry.findMany({
      where: { stageId },
    });

    const records = new Map<string, PoolRecord>();
    for (const s of standings) {
      records.set(s.entryId, {
        wins: 0,
        losses: 0,
        setsFor: 0,
        setsAgainst: 0,
        gamesFor: 0,
        gamesAgainst: 0,
        headToHead: {},
      });
    }

    for (const fixture of fixtures) {
      if (
        !fixture.entryAId ||
        !fixture.entryBId ||
        !fixture.result?.winnerEntryId
      )
        continue;
      const winnerId = fixture.result.winnerEntryId;
      const loserId =
        winnerId === fixture.entryAId ? fixture.entryBId : fixture.entryAId;
      const winnerRecord = records.get(winnerId);
      const loserRecord = records.get(loserId);
      if (!winnerRecord || !loserRecord) continue;

      winnerRecord.wins++;
      loserRecord.losses++;
      winnerRecord.headToHead[loserId] = 'win';
      loserRecord.headToHead[winnerId] = 'loss';

      const sets =
        (
          fixture.result.scoreJson as {
            sets?: Array<{ a: number; b: number }>;
          } | null
        )?.sets ?? [];
      const aIsWinner = winnerId === fixture.entryAId;
      const setsWonByA = sets.filter((s) => s.a > s.b).length;
      const setsWonByB = sets.filter((s) => s.b > s.a).length;
      const gamesA = sets.reduce((sum, s) => sum + s.a, 0);
      const gamesB = sets.reduce((sum, s) => sum + s.b, 0);

      winnerRecord.setsFor += aIsWinner ? setsWonByA : setsWonByB;
      winnerRecord.setsAgainst += aIsWinner ? setsWonByB : setsWonByA;
      loserRecord.setsFor += aIsWinner ? setsWonByB : setsWonByA;
      loserRecord.setsAgainst += aIsWinner ? setsWonByA : setsWonByB;

      winnerRecord.gamesFor += aIsWinner ? gamesA : gamesB;
      winnerRecord.gamesAgainst += aIsWinner ? gamesB : gamesA;
      loserRecord.gamesFor += aIsWinner ? gamesB : gamesA;
      loserRecord.gamesAgainst += aIsWinner ? gamesA : gamesB;
    }

    const points = new Map<string, number>();
    for (const [entryId, record] of records) {
      points.set(
        entryId,
        record.wins * rules.pointsPerWin + record.losses * rules.pointsPerLoss,
      );
    }

    const compareByTiebreaker = (
      a: string,
      b: string,
      breaker: Tiebreaker,
    ): number => {
      const ra = records.get(a)!;
      const rb = records.get(b)!;
      switch (breaker) {
        case 'headToHead':
          if (ra.headToHead[b] === 'win') return -1;
          if (ra.headToHead[b] === 'loss') return 1;
          return 0;
        case 'setRatio':
          return rb.setsFor - rb.setsAgainst - (ra.setsFor - ra.setsAgainst);
        case 'gameRatio':
          return (
            rb.gamesFor - rb.gamesAgainst - (ra.gamesFor - ra.gamesAgainst)
          );
        case 'buchholz':
        case 'random':
        default:
          return 0;
      }
    };

    const ordered = [...records.keys()].sort((a, b) => {
      const byPoints = (points.get(b) ?? 0) - (points.get(a) ?? 0);
      if (byPoints !== 0) return byPoints;
      for (const breaker of rules.tiebreakerOrder) {
        const result = compareByTiebreaker(a, b, breaker);
        if (result !== 0) return result;
      }
      return 0;
    });

    for (let i = 0; i < ordered.length; i++) {
      const entryId = ordered[i];
      const existing = standings.find((s) => s.entryId === entryId)!;
      const record = records.get(entryId)!;
      await this.prisma.standingEntry.update({
        where: { id: existing.id },
        data: {
          rank: i + 1,
          points: points.get(entryId) ?? 0,
          record: { wins: record.wins, losses: record.losses },
        },
      });
    }
  }
}
