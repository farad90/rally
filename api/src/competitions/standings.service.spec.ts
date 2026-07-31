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
