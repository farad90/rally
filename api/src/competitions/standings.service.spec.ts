import { PrismaService } from '../prisma/prisma.service';
import { StandingsService } from './standings.service';

const STAGE_ID = 'stage-1';

function makeFixture(
  id: string,
  entryAId: string,
  entryBId: string,
  winnerEntryId: string,
) {
  return {
    id,
    entryAId,
    entryBId,
    parentFixtureId: null,
    status: 'played',
    result: { winnerEntryId, scoreJson: { sets: [] } },
  };
}

describe('StandingsService.recomputePoolStandings — Buchholz tiebreaker (v2.4 §3.3)', () => {
  it('ranks a points-tied pair by the sum of their own opponents points, not left as a no-op tie', async () => {
    // Swiss-style partial pairing (NOT a full round robin — Buchholz can't
    // discriminate an equal-points tie there, since everyone shares the
    // same opponent pool). Round 1: A beats B, C beats D. Round 2: A beats
    // C, D beats B.
    // Final points (1 per win): A=2, C=1, D=1, B=0 — C and D are tied.
    // C's opponents: D (1pt) + A (2pt) = Buchholz 3.
    // D's opponents: C (1pt) + B (0pt) = Buchholz 1.
    // So C must rank above D despite equal points.
    const fixtures = [
      makeFixture('f1', 'A', 'B', 'A'),
      makeFixture('f2', 'C', 'D', 'C'),
      makeFixture('f3', 'A', 'C', 'A'),
      makeFixture('f4', 'D', 'B', 'D'),
    ];
    const standingRows = ['A', 'B', 'C', 'D'].map((entryId) => ({
      id: `standing-${entryId}`,
      entryId,
    }));

    const updateCalls: Array<{ entryId: string; rank: number }> = [];
    const prisma = {
      fixture: { findMany: jest.fn().mockResolvedValue(fixtures) },
      standingEntry: {
        findMany: jest.fn().mockResolvedValue(standingRows),
        update: jest.fn().mockImplementation(({ where, data }) => {
          const row = standingRows.find((r) => r.id === where.id)!;
          updateCalls.push({ entryId: row.entryId, rank: data.rank });
          return Promise.resolve(undefined);
        }),
      },
    } as unknown as PrismaService;

    const service = new StandingsService(prisma);
    await service.recomputePoolStandings(STAGE_ID, {
      pointsPerWin: 1,
      pointsPerLoss: 0,
      tiebreakerOrder: ['buchholz'],
    });

    const rankOf = (entryId: string) =>
      updateCalls.find((c) => c.entryId === entryId)!.rank;

    expect(rankOf('A')).toBe(1); // 2 points, outright leader
    expect(rankOf('C')).toBe(2); // tied on points with D, higher Buchholz
    expect(rankOf('D')).toBe(3); // tied on points with C, lower Buchholz
    expect(rankOf('B')).toBe(4); // 0 points
  });

  it('a full round robin never lets Buchholz discriminate an equal-points tie (everyone shares the same opponent pool) — falls through to no preference, matching pre-existing "random" behavior', async () => {
    // A beats B, A beats C, D beats A, B beats C, D beats B, C beats D.
    // Points: A=2, D=2, B=1, C=1.
    const fixtures = [
      makeFixture('f1', 'A', 'B', 'A'),
      makeFixture('f2', 'A', 'C', 'A'),
      makeFixture('f3', 'D', 'A', 'D'),
      makeFixture('f4', 'B', 'C', 'B'),
      makeFixture('f5', 'D', 'B', 'D'),
      makeFixture('f6', 'C', 'D', 'C'),
    ];
    const standingRows = ['A', 'B', 'C', 'D'].map((entryId) => ({
      id: `standing-${entryId}`,
      entryId,
    }));
    const updateCalls: Array<{ entryId: string; rank: number }> = [];
    const prisma = {
      fixture: { findMany: jest.fn().mockResolvedValue(fixtures) },
      standingEntry: {
        findMany: jest.fn().mockResolvedValue(standingRows),
        update: jest.fn().mockImplementation(({ where, data }) => {
          const row = standingRows.find((r) => r.id === where.id)!;
          updateCalls.push({ entryId: row.entryId, rank: data.rank });
          return Promise.resolve(undefined);
        }),
      },
    } as unknown as PrismaService;

    const service = new StandingsService(prisma);
    await service.recomputePoolStandings(STAGE_ID, {
      pointsPerWin: 1,
      pointsPerLoss: 0,
      tiebreakerOrder: ['buchholz'],
    });

    const rankOf = (entryId: string) =>
      updateCalls.find((c) => c.entryId === entryId)!.rank;

    // A and D (2 points each) take ranks 1-2 in some order; B and C
    // (1 point each) take ranks 3-4 in some order — Buchholz can't break
    // either tie here, only the points split is asserted.
    expect([rankOf('A'), rankOf('D')].sort()).toEqual([1, 2]);
    expect([rankOf('B'), rankOf('C')].sort()).toEqual([3, 4]);
  });
});

describe('StandingsService.recomputePoolStandings — circular three-way tie (group of 3, one-set matches)', () => {
  const withSets = (
    id: string,
    a: string,
    b: string,
    winner: string,
    sets: Array<{ a: number; b: number }>,
  ) => ({
    ...makeFixture(id, a, b, winner),
    result: { winnerEntryId: winner, scoreJson: { sets } },
  });

  async function rank(fixtures: ReturnType<typeof withSets>[]) {
    const rows = ['A', 'B', 'C'].map((entryId) => ({
      id: `standing-${entryId}`,
      entryId,
    }));
    const calls: Record<string, number> = {};
    const prisma = {
      fixture: { findMany: jest.fn().mockResolvedValue(fixtures) },
      standingEntry: {
        findMany: jest.fn().mockResolvedValue(rows),
        update: jest.fn().mockImplementation(({ where, data }) => {
          calls[rows.find((r) => r.id === where.id)!.entryId] = data.rank;
          return Promise.resolve(undefined);
        }),
      },
    } as unknown as PrismaService;
    await new StandingsService(prisma).recomputePoolStandings(STAGE_ID, {
      pointsPerWin: 1,
      pointsPerLoss: 0,
      tiebreakerOrder: ['headToHead', 'setRatio', 'gameRatio', 'random'],
    });
    return calls;
  }

  it('A>B, B>C, C>A: game difference decides, independent of fixture order', async () => {
    // A: +6-0 -2-6 => +... A beat B 6-0, lost to C 4-6 => games 10-6 (+4)
    // B: beat C 6-4, lost to A 0-6 => 6-10 (-4)... make C clearly worst
    const ab = withSets('1', 'A', 'B', 'A', [{ a: 6, b: 0 }]);
    const bc = withSets('2', 'B', 'C', 'B', [{ a: 6, b: 4 }]);
    const ca = withSets('3', 'C', 'A', 'C', [{ a: 6, b: 4 }]);
    // games: A 6+4=10 / 0+6=6 (+4); B 0+6=6 / 6+4=10 (-4); C 4+6=10 / 6+4=10 (0)
    for (const order of [
      [ab, bc, ca],
      [ca, bc, ab],
      [bc, ab, ca],
    ]) {
      const r = await rank(order);
      expect(r).toEqual({ A: 1, C: 2, B: 3 });
    }
  });
});

describe('StandingsService.recomputePoolStandings — table columns and an open tie', () => {
  const played = (
    id: string,
    a: string,
    b: string,
    winner: string,
    set: { a: number; b: number; tb?: { a: number; b: number } },
  ) => ({
    ...makeFixture(id, a, b, winner),
    result: { winnerEntryId: winner, scoreJson: { sets: [set] } },
  });

  async function run(
    fixtures: ReturnType<typeof played>[],
    tieOrder?: string[],
  ) {
    const rows = ['A', 'B', 'C'].map((entryId) => ({
      id: `standing-${entryId}`,
      entryId,
    }));
    const written: Record<string, { rank: number; record: any }> = {};
    const prisma = {
      fixture: { findMany: jest.fn().mockResolvedValue(fixtures) },
      standingEntry: {
        findMany: jest.fn().mockResolvedValue(rows),
        update: jest.fn().mockImplementation(({ where, data }) => {
          written[rows.find((r) => r.id === where.id)!.entryId] = {
            rank: data.rank,
            record: data.record,
          };
          return Promise.resolve(undefined);
        }),
      },
    } as unknown as PrismaService;
    await new StandingsService(prisma).recomputePoolStandings(STAGE_ID, {
      pointsPerWin: 1,
      pointsPerLoss: 0,
      tiebreakerOrder: ['headToHead', 'setRatio', 'gameRatio', 'random'],
      tieOrder,
    });
    return written;
  }

  // A beat B 6-3, B beat C 6-3, C beat A 6-3: level on points and on games.
  const circle = [
    played('1', 'A', 'B', 'A', { a: 6, b: 3 }),
    played('2', 'B', 'C', 'B', { a: 6, b: 3 }),
    played('3', 'C', 'A', 'C', { a: 6, b: 3 }),
  ];

  it('stores games for/against; a tiebreak win counts as a one-game win', async () => {
    const r = await run([
      played('1', 'A', 'B', 'A', { a: 7, b: 6, tb: { a: 7, b: 5 } }),
    ]);
    expect(r.A.record).toMatchObject({ gamesFor: 7, gamesAgainst: 6 });
    expect(r.B.record).toMatchObject({ gamesFor: 6, gamesAgainst: 7 });
  });

  it('flags a three-way tie that nothing separates', async () => {
    const r = await run(circle);
    expect(r.A.record.tied && r.B.record.tied && r.C.record.tied).toBe(true);
  });

  it("lets the organizer's order decide it, and clears the flag", async () => {
    const r = await run(circle, ['C', 'A', 'B']);
    expect([r.C.rank, r.A.rank, r.B.rank]).toEqual([1, 2, 3]);
    expect(r.C.record.tied).toBe(false);
  });
});
