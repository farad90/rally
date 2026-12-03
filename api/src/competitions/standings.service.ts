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
  opponents: string[]; // every decided fixture's opponent entryId — Buchholz's own input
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

  /**
   * Stage 8.9 registration — Ladder's `lateJoinPolicy` (v2.3 §2.2), applied
   * for real for the first time (previously documented-but-unenforced,
   * since no join-after-creation path existed). `appendToBottom` is a
   * plain insert at the worst rank; `insertByRating` finds where the new
   * entry's rating fits among current entries' ratings and shifts
   * everyone from that point down by one — same shift mechanics
   * `applyLadderResult`'s cascade mode already uses, just insertion
   * instead of a result-driven move.
   */
  async insertLateJoinEntry(
    stageId: string,
    newEntryId: string,
    policy: 'appendToBottom' | 'insertByRating',
    newEntryRating: number | null,
  ) {
    const standings = await this.prisma.standingEntry.findMany({
      where: { stageId },
      orderBy: { rank: 'asc' },
    });

    let insertAt = standings.length; // default: append to bottom
    if (policy === 'insertByRating' && newEntryRating != null) {
      const entries = await this.prisma.entry.findMany({
        where: { id: { in: standings.map((s) => s.entryId) } },
      });
      const ratingByEntryId = new Map(entries.map((e) => [e.id, e.rating]));
      insertAt = standings.findIndex((s) => {
        const rating = ratingByEntryId.get(s.entryId);
        return rating != null && rating < newEntryRating;
      });
      if (insertAt === -1) insertAt = standings.length;
    }

    for (let i = standings.length - 1; i >= insertAt; i--) {
      await this.prisma.standingEntry.update({
        where: { id: standings[i].id },
        data: { rank: i + 2 },
      });
    }
    await this.prisma.standingEntry.create({
      data: {
        stageId,
        entryId: newEntryId,
        rank: insertAt + 1,
        points: 0,
        record: {},
      },
    });
  }

  async recomputePoolStandings(
    stageId: string,
    rules: Pick<
      PoolRules,
      'pointsPerWin' | 'pointsPerLoss' | 'tiebreakerOrder' | 'tieOrder'
    >,
  ) {
    // parentFixtureId: null — excludes Team ties' nested rubber Fixtures
    // (same collision the round-based bracket queries in
    // progression.service.ts guard against, stage 8.9 fix).
    const fixtures = await this.prisma.fixture.findMany({
      where: {
        stageId,
        status: { in: ['played', 'walkover'] },
        parentFixtureId: null,
      },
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
        opponents: [],
      });
    }

    for (const fixture of fixtures) {
      if (
        !fixture.entryAId ||
        !fixture.entryBId ||
        !fixture.result?.winnerEntryId
      )
        continue;
      // A player's report counts only once confirmed. (Walkovers and
      // derived team ties have no reporter and always count.)
      if (fixture.result.reportedByUserId && !fixture.result.confirmedByUserId)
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
      winnerRecord.opponents.push(loserId);
      loserRecord.opponents.push(winnerId);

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

    // Buchholz (§3.3) — the sum of an entry's own opponents' points totals,
    // computed AFTER every entry's own points are final so it reflects the
    // whole field. Standard Swiss-tournament math: a higher Buchholz score
    // means tougher opposition faced, so it ranks better on a tie, same
    // "higher wins" direction as points/setRatio/gameRatio above.
    const buchholz = new Map<string, number>();
    for (const [entryId, record] of records) {
      buchholz.set(
        entryId,
        record.opponents.reduce(
          (sum, opponentId) => sum + (points.get(opponentId) ?? 0),
          0,
        ),
      );
    }

    const tiedAt = new Map<number, string[]>();
    for (const [entryId, pts] of points) {
      tiedAt.set(pts, [...(tiedAt.get(pts) ?? []), entryId]);
    }

    const compareByTiebreaker = (
      a: string,
      b: string,
      breaker: Tiebreaker,
    ): number => {
      const ra = records.get(a)!;
      const rb = records.get(b)!;
      switch (breaker) {
        case 'headToHead': {
          // Three or more level on points: the game difference decides, not
          // the results among them.
          if ((tiedAt.get(points.get(a) ?? 0)?.length ?? 0) >= 3) return 0;
          // Only ever called for entries on equal points. Count wins against
          // the whole tied group: with two tied this is the direct result,
          // and with three or more it stays a consistent ordering (a circle
          // A>B>C>A gives everyone one win, so the next tiebreaker decides
          // instead of the sort seeing a contradictory pairwise order).
          const tied = tiedAt.get(points.get(a) ?? 0) ?? [];
          const winsInGroup = (r: PoolRecord) =>
            tied.filter((id) => r.headToHead[id] === 'win').length;
          return winsInGroup(rb) - winsInGroup(ra);
        }
        case 'setRatio': {
          // Three or more level on points: game difference decides first,
          // not set difference. Skip setRatio for three-or-more-way ties so
          // gameRatio becomes the first effective tiebreaker.
          if ((tiedAt.get(points.get(a) ?? 0)?.length ?? 0) >= 3) return 0;
          return rb.setsFor - rb.setsAgainst - (ra.setsFor - ra.setsAgainst);
        }
        case 'gameRatio':
          return (
            rb.gamesFor - rb.gamesAgainst - (ra.gamesFor - ra.gamesAgainst)
          );
        case 'buchholz':
          return (buchholz.get(b) ?? 0) - (buchholz.get(a) ?? 0);
        case 'random': {
          // Last resort: the organizer's own choice among entries that are
          // still level. Without one the tie stays open (flagged below).
          const order = rules.tieOrder ?? [];
          const ia = order.indexOf(a);
          const ib = order.indexOf(b);
          if (ia === -1 && ib === -1) return 0;
          if (ia === -1) return 1;
          if (ib === -1) return -1;
          return ia - ib;
        }
        default:
          return 0;
      }
    };

    const compareEntries = (a: string, b: string): number => {
      const byPoints = (points.get(b) ?? 0) - (points.get(a) ?? 0);
      if (byPoints !== 0) return byPoints;
      for (const breaker of rules.tiebreakerOrder) {
        const result = compareByTiebreaker(a, b, breaker);
        if (result !== 0) return result;
      }
      return 0;
    };

    const ordered = [...records.keys()].sort(compareEntries);
    // Neighbours no tiebreaker (and no choice by the organizer) can separate.
    const stillTied = new Set<string>();
    for (let i = 0; i + 1 < ordered.length; i++) {
      if (compareEntries(ordered[i], ordered[i + 1]) === 0) {
        stillTied.add(ordered[i]);
        stillTied.add(ordered[i + 1]);
      }
    }

    for (let i = 0; i < ordered.length; i++) {
      const entryId = ordered[i];
      const existing = standings.find((s) => s.entryId === entryId)!;
      const record = records.get(entryId)!;
      await this.prisma.standingEntry.update({
        where: { id: existing.id },
        data: {
          rank: i + 1,
          points: points.get(entryId) ?? 0,
          record: {
            wins: record.wins,
            losses: record.losses,
            gamesFor: record.gamesFor,
            gamesAgainst: record.gamesAgainst,
            tied: stillTied.has(entryId),
          },
        },
      });
    }
  }
}
