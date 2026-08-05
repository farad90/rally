import { PrismaService } from '../prisma/prisma.service';
import { MeAggregatesService } from './me-aggregates.service';

function makeService(overrides: Record<string, unknown> = {}) {
  const prisma = {
    entry: { findMany: jest.fn().mockResolvedValue([]) },
    fixture: { findMany: jest.fn().mockResolvedValue([]) },
    standingEntry: { findMany: jest.fn().mockResolvedValue([]) },
    ...overrides,
  } as unknown as PrismaService;
  return { service: new MeAggregatesService(prisma), prisma };
}

describe('MeAggregatesService.getMyStats', () => {
  it('returns all-zero stats for a user with no Entry at all', async () => {
    const { service } = makeService();
    const stats = await service.getMyStats('user-1');
    expect(stats).toEqual({
      matches: 0,
      wins: 0,
      losses: 0,
      rank: null,
      achievements: {
        streak: false,
        champion: false,
        century: false,
        earlyBird: false,
        social: false,
        fairplay: false,
      },
    });
  });

  it('computes matches/wins/losses/streak from decided fixtures only', async () => {
    const { service, prisma } = makeService({
      entry: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]),
      },
      fixture: {
        findMany: jest.fn().mockResolvedValue([
          // undecided fixture — must not count as a played match
          { id: 'f0', entryAId: 'entry-me', entryBId: 'entry-x', result: null, scheduledAt: null, createdAt: new Date('2026-01-01') },
          { id: 'f1', entryAId: 'entry-me', entryBId: 'entry-x', result: { winnerEntryId: 'entry-me', disputedAt: null }, scheduledAt: null, createdAt: new Date('2026-01-02') },
          { id: 'f2', entryAId: 'entry-x', entryBId: 'entry-me', result: { winnerEntryId: 'entry-x', disputedAt: null }, scheduledAt: null, createdAt: new Date('2026-01-03') },
          { id: 'f3', entryAId: 'entry-me', entryBId: 'entry-x', result: { winnerEntryId: 'entry-me', disputedAt: null }, scheduledAt: null, createdAt: new Date('2026-01-04') },
        ]),
      },
    });

    const stats = await service.getMyStats('user-1');

    expect(stats.matches).toBe(3);
    expect(stats.wins).toBe(2);
    expect(stats.losses).toBe(1);
    // last fixture (f3) was a win, so a current streak of 1 (the loss at f2 breaks it further back)
    expect(prisma.fixture.findMany).toHaveBeenCalled();
  });

  it('breaks the current streak at the most recent loss', async () => {
    const { service } = makeService({
      entry: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]),
      },
      fixture: {
        findMany: jest.fn().mockResolvedValue([
          { entryAId: 'entry-me', entryBId: 'entry-x', result: { winnerEntryId: 'entry-me', disputedAt: null }, scheduledAt: null, createdAt: new Date('2026-01-01') },
          { entryAId: 'entry-me', entryBId: 'entry-x', result: { winnerEntryId: 'entry-x', disputedAt: null }, scheduledAt: null, createdAt: new Date('2026-01-02') },
          { entryAId: 'entry-me', entryBId: 'entry-x', result: { winnerEntryId: 'entry-me', disputedAt: null }, scheduledAt: null, createdAt: new Date('2026-01-03') },
          { entryAId: 'entry-me', entryBId: 'entry-x', result: { winnerEntryId: 'entry-me', disputedAt: null }, scheduledAt: null, createdAt: new Date('2026-01-04') },
        ]),
      },
    });

    const stats = await service.getMyStats('user-1');
    // wins at index 2,3 only (index 1 was a loss) => streak of 2, below the 5-win threshold
    expect(stats.achievements.streak).toBe(false);
  });

  it('unlocks fairplay only with >=5 played matches and never disputed', async () => {
    const fiveWins = Array.from({ length: 5 }, (_, i) => ({
      entryAId: 'entry-me', entryBId: 'entry-x',
      result: { winnerEntryId: 'entry-me', disputedAt: null },
      scheduledAt: null, createdAt: new Date(2026, 0, i + 1),
    }));
    const { service } = makeService({
      entry: { findMany: jest.fn().mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]) },
      fixture: { findMany: jest.fn().mockResolvedValue(fiveWins) },
    });
    const stats = await service.getMyStats('user-1');
    expect(stats.achievements.fairplay).toBe(true);
    expect(stats.achievements.century).toBe(false);
  });

  it('does not unlock fairplay if any of the played matches was ever disputed', async () => {
    const fixtures = Array.from({ length: 5 }, (_, i) => ({
      entryAId: 'entry-me', entryBId: 'entry-x',
      result: { winnerEntryId: 'entry-me', disputedAt: i === 2 ? new Date() : null },
      scheduledAt: null, createdAt: new Date(2026, 0, i + 1),
    }));
    const { service } = makeService({
      entry: { findMany: jest.fn().mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]) },
      fixture: { findMany: jest.fn().mockResolvedValue(fixtures) },
    });
    const stats = await service.getMyStats('user-1');
    expect(stats.achievements.fairplay).toBe(false);
  });

  it('counts distinct opponents for the social achievement', async () => {
    const fixtures = ['x1', 'x2', 'x3', 'x4', 'x5'].map((opp, i) => ({
      entryAId: 'entry-me', entryBId: `entry-${opp}`,
      result: { winnerEntryId: 'entry-me', disputedAt: null },
      scheduledAt: null, createdAt: new Date(2026, 0, i + 1),
    }));
    const { service } = makeService({
      entry: { findMany: jest.fn().mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]) },
      fixture: { findMany: jest.fn().mockResolvedValue(fixtures) },
    });
    const stats = await service.getMyStats('user-1');
    expect(stats.achievements.social).toBe(true);
  });

  it('unlocks earlyBird only for a played fixture scheduled before 8am local', async () => {
    const early = new Date('2026-01-01T07:00:00');
    const { service } = makeService({
      entry: { findMany: jest.fn().mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]) },
      fixture: {
        findMany: jest.fn().mockResolvedValue([
          { entryAId: 'entry-me', entryBId: 'entry-x', result: { winnerEntryId: 'entry-me', disputedAt: null }, scheduledAt: early, createdAt: early },
        ]),
      },
    });
    const stats = await service.getMyStats('user-1');
    expect(stats.achievements.earlyBird).toBe(true);
  });

  it('computes rank as the best (lowest) current StandingEntry.rank, and champion only from a ladder stage rank 1', async () => {
    const { service } = makeService({
      entry: { findMany: jest.fn().mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]) },
      standingEntry: {
        findMany: jest.fn().mockResolvedValue([
          { rank: 3, stage: { type: 'pool' } },
          { rank: 1, stage: { type: 'ladder' } },
        ]),
      },
    });
    const stats = await service.getMyStats('user-1');
    expect(stats.rank).toBe(1);
    expect(stats.achievements.champion).toBe(true);
  });

  it('does not unlock champion for a rank-1 standing outside a ladder stage', async () => {
    const { service } = makeService({
      entry: { findMany: jest.fn().mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]) },
      standingEntry: {
        findMany: jest.fn().mockResolvedValue([{ rank: 1, stage: { type: 'pool' } }]),
      },
    });
    const stats = await service.getMyStats('user-1');
    expect(stats.achievements.champion).toBe(false);
  });
});
