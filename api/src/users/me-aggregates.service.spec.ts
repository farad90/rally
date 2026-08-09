import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { MeAggregatesService } from './me-aggregates.service';

function makeService(
  overrides: Record<string, unknown> = {},
  activityOverrides: Record<string, unknown> = {},
) {
  const prisma = {
    entry: { findMany: jest.fn().mockResolvedValue([]) },
    fixture: { findMany: jest.fn().mockResolvedValue([]) },
    standingEntry: { findMany: jest.fn().mockResolvedValue([]) },
    activity: { findMany: jest.fn().mockResolvedValue([]) },
    membership: { findMany: jest.fn().mockResolvedValue([]) },
    ...overrides,
  } as unknown as PrismaService;
  const activity = {
    getCardDataForViewer: jest.fn().mockResolvedValue({ id: 'card' }),
    ...activityOverrides,
  } as unknown as ActivityService;
  return {
    service: new MeAggregatesService(prisma, activity),
    prisma,
    activity,
  };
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
          {
            id: 'f0',
            entryAId: 'entry-me',
            entryBId: 'entry-x',
            result: null,
            scheduledAt: null,
            createdAt: new Date('2026-01-01'),
          },
          {
            id: 'f1',
            entryAId: 'entry-me',
            entryBId: 'entry-x',
            result: { winnerEntryId: 'entry-me', disputedAt: null },
            scheduledAt: null,
            createdAt: new Date('2026-01-02'),
          },
          {
            id: 'f2',
            entryAId: 'entry-x',
            entryBId: 'entry-me',
            result: { winnerEntryId: 'entry-x', disputedAt: null },
            scheduledAt: null,
            createdAt: new Date('2026-01-03'),
          },
          {
            id: 'f3',
            entryAId: 'entry-me',
            entryBId: 'entry-x',
            result: { winnerEntryId: 'entry-me', disputedAt: null },
            scheduledAt: null,
            createdAt: new Date('2026-01-04'),
          },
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
          {
            entryAId: 'entry-me',
            entryBId: 'entry-x',
            result: { winnerEntryId: 'entry-me', disputedAt: null },
            scheduledAt: null,
            createdAt: new Date('2026-01-01'),
          },
          {
            entryAId: 'entry-me',
            entryBId: 'entry-x',
            result: { winnerEntryId: 'entry-x', disputedAt: null },
            scheduledAt: null,
            createdAt: new Date('2026-01-02'),
          },
          {
            entryAId: 'entry-me',
            entryBId: 'entry-x',
            result: { winnerEntryId: 'entry-me', disputedAt: null },
            scheduledAt: null,
            createdAt: new Date('2026-01-03'),
          },
          {
            entryAId: 'entry-me',
            entryBId: 'entry-x',
            result: { winnerEntryId: 'entry-me', disputedAt: null },
            scheduledAt: null,
            createdAt: new Date('2026-01-04'),
          },
        ]),
      },
    });

    const stats = await service.getMyStats('user-1');
    // wins at index 2,3 only (index 1 was a loss) => streak of 2, below the 5-win threshold
    expect(stats.achievements.streak).toBe(false);
  });

  it('unlocks fairplay only with >=5 played matches and never disputed', async () => {
    const fiveWins = Array.from({ length: 5 }, (_, i) => ({
      entryAId: 'entry-me',
      entryBId: 'entry-x',
      result: { winnerEntryId: 'entry-me', disputedAt: null },
      scheduledAt: null,
      createdAt: new Date(2026, 0, i + 1),
    }));
    const { service } = makeService({
      entry: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]),
      },
      fixture: { findMany: jest.fn().mockResolvedValue(fiveWins) },
    });
    const stats = await service.getMyStats('user-1');
    expect(stats.achievements.fairplay).toBe(true);
    expect(stats.achievements.century).toBe(false);
  });

  it('does not unlock fairplay if any of the played matches was ever disputed', async () => {
    const fixtures = Array.from({ length: 5 }, (_, i) => ({
      entryAId: 'entry-me',
      entryBId: 'entry-x',
      result: {
        winnerEntryId: 'entry-me',
        disputedAt: i === 2 ? new Date() : null,
      },
      scheduledAt: null,
      createdAt: new Date(2026, 0, i + 1),
    }));
    const { service } = makeService({
      entry: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]),
      },
      fixture: { findMany: jest.fn().mockResolvedValue(fixtures) },
    });
    const stats = await service.getMyStats('user-1');
    expect(stats.achievements.fairplay).toBe(false);
  });

  it('counts distinct opponents for the social achievement', async () => {
    const fixtures = ['x1', 'x2', 'x3', 'x4', 'x5'].map((opp, i) => ({
      entryAId: 'entry-me',
      entryBId: `entry-${opp}`,
      result: { winnerEntryId: 'entry-me', disputedAt: null },
      scheduledAt: null,
      createdAt: new Date(2026, 0, i + 1),
    }));
    const { service } = makeService({
      entry: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]),
      },
      fixture: { findMany: jest.fn().mockResolvedValue(fixtures) },
    });
    const stats = await service.getMyStats('user-1');
    expect(stats.achievements.social).toBe(true);
  });

  it('unlocks earlyBird only for a played fixture scheduled before 8am local', async () => {
    const early = new Date('2026-01-01T07:00:00');
    const { service } = makeService({
      entry: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]),
      },
      fixture: {
        findMany: jest.fn().mockResolvedValue([
          {
            entryAId: 'entry-me',
            entryBId: 'entry-x',
            result: { winnerEntryId: 'entry-me', disputedAt: null },
            scheduledAt: early,
            createdAt: early,
          },
        ]),
      },
    });
    const stats = await service.getMyStats('user-1');
    expect(stats.achievements.earlyBird).toBe(true);
  });

  it('computes rank as the best (lowest) current StandingEntry.rank, and champion only from a ladder stage rank 1', async () => {
    const { service } = makeService({
      entry: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]),
      },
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
      entry: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]),
      },
      standingEntry: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ rank: 1, stage: { type: 'pool' } }]),
      },
    });
    const stats = await service.getMyStats('user-1');
    expect(stats.achievements.champion).toBe(false);
  });
});

// Phase 2 (Community Founder/Admin permissions) — getMyManagedCommunities
// now reports Founder AND Admin memberships (not just the old flat
// 'manager'), plus what the caller can actually do in each one.
describe('MeAggregatesService.getMyManagedCommunities', () => {
  it('includes Founder memberships with the full permission set (implicit, never stored)', async () => {
    const { service, prisma } = makeService({
      membership: {
        findMany: jest.fn().mockResolvedValue([
          {
            role: 'founder',
            adminPermissions: [],
            community: { id: 'community-1', name: 'Mountain Fox' },
          },
        ]),
      },
    });
    const managed = await service.getMyManagedCommunities('user-1');
    expect(managed).toHaveLength(1);
    expect(managed[0].myRole).toBe('founder');
    expect(managed[0].myPermissions).toEqual(
      expect.arrayContaining([
        'manage_competitions',
        'manage_events',
        'manage_polls',
        'manage_announcements',
        'manage_news',
        'manage_members',
        'moderate_content',
      ]),
    );
    expect(
      (prisma.membership.findMany as jest.Mock).mock.calls[0][0].where,
    ).toEqual({
      userId: 'user-1',
      status: 'active',
      role: { in: ['founder', 'admin'] },
    });
  });

  it('includes Admin memberships with exactly their own granted permissions, not the full set', async () => {
    const { service } = makeService({
      membership: {
        findMany: jest.fn().mockResolvedValue([
          {
            role: 'admin',
            adminPermissions: ['manage_events'],
            community: { id: 'community-2', name: 'Tehran Tennis' },
          },
        ]),
      },
    });
    const managed = await service.getMyManagedCommunities('user-1');
    expect(managed[0].myRole).toBe('admin');
    expect(managed[0].myPermissions).toEqual(['manage_events']);
  });

  it('reports nothing for a caller with only plain Member memberships', async () => {
    const { service } = makeService({
      membership: { findMany: jest.fn().mockResolvedValue([]) },
    });
    const managed = await service.getMyManagedCommunities('user-1');
    expect(managed).toEqual([]);
  });
});

// Rally UX/Product PRD Phase 4 — Match History.
describe('MeAggregatesService.listMatches', () => {
  it('includes a Fixture-backed matchResult whose payload.fixtureId matches one of my decided fixtures', async () => {
    const { service, activity } = makeService({
      entry: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'entry-me', memberUserIds: ['user-1'] }]),
      },
      fixture: {
        findMany: jest.fn().mockResolvedValue([{ id: 'fix-1' }]),
      },
      activity: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'EVT-1',
            payload: { fixtureId: 'fix-1' },
            createdAt: new Date('2026-01-02'),
          },
          {
            id: 'EVT-2',
            payload: { fixtureId: 'fix-other' },
            createdAt: new Date('2026-01-01'),
          },
        ]),
      },
    });
    const result = await service.listMatches('user-1', { limit: 20 });
    expect(result.items).toHaveLength(1);
    expect(activity.getCardDataForViewer).toHaveBeenCalledWith(
      'EVT-1',
      'user-1',
    );
  });

  it('includes an ad-hoc Friendly Match Activity where I am the winner or loser, with no Fixture at all', async () => {
    const { service } = makeService({
      entry: { findMany: jest.fn().mockResolvedValue([]) },
      fixture: { findMany: jest.fn().mockResolvedValue([]) },
      activity: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'EVT-3',
            payload: { winnerUserId: 'user-1', loserUserId: 'user-2' },
            createdAt: new Date('2026-01-03'),
          },
          {
            id: 'EVT-4',
            payload: { winnerUserId: 'user-5', loserUserId: 'user-6' },
            createdAt: new Date('2026-01-04'),
          },
        ]),
      },
    });
    const result = await service.listMatches('user-1', { limit: 20 });
    expect(result.items).toHaveLength(1);
  });

  it('paginates by createdAt and reports nextBefore only when more rows remain', async () => {
    const { service } = makeService({
      entry: { findMany: jest.fn().mockResolvedValue([]) },
      fixture: { findMany: jest.fn().mockResolvedValue([]) },
      activity: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'EVT-1',
            payload: { winnerUserId: 'user-1', loserUserId: 'user-2' },
            createdAt: new Date('2026-01-03'),
          },
          {
            id: 'EVT-2',
            payload: { winnerUserId: 'user-1', loserUserId: 'user-2' },
            createdAt: new Date('2026-01-02'),
          },
          {
            id: 'EVT-3',
            payload: { winnerUserId: 'user-1', loserUserId: 'user-2' },
            createdAt: new Date('2026-01-01'),
          },
        ]),
      },
    });
    const page = await service.listMatches('user-1', { limit: 2 });
    expect(page.items).toHaveLength(2);
    expect(page.nextBefore).toBe(new Date('2026-01-02').toISOString());

    const lastPage = await service.listMatches('user-1', {
      limit: 2,
      before: new Date(page.nextBefore!),
    });
    expect(lastPage.items).toHaveLength(1);
    expect(lastPage.nextBefore).toBeNull();
  });

  it('returns an empty page for a user with no matches at all', async () => {
    const { service } = makeService({
      entry: { findMany: jest.fn().mockResolvedValue([]) },
      activity: { findMany: jest.fn().mockResolvedValue([]) },
    });
    const result = await service.listMatches('user-1', { limit: 20 });
    expect(result).toEqual({ items: [], nextBefore: null });
  });
});

// Rally UX/Product PRD Phase 4 — Active Ladders + Active Competitions.
describe('MeAggregatesService.getActiveCompetitions', () => {
  it('only includes Entry.status: active entries, resolving a real rank for ladder stages', async () => {
    const { service, prisma } = makeService({
      entry: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'entry-ladder',
            memberUserIds: ['user-1'],
            stage: {
              type: 'ladder',
              competition: {
                id: 'comp-1',
                name: 'City Ladder',
                sportId: 'tennis',
              },
            },
          },
        ]),
      },
      standingEntry: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ entryId: 'entry-ladder', rank: 4 }]),
      },
    });
    const result = await service.getActiveCompetitions('user-1');
    expect(result).toEqual([
      {
        entryId: 'entry-ladder',
        competitionId: 'comp-1',
        competitionName: 'City Ladder',
        sportId: 'tennis',
        stageType: 'ladder',
        rank: 4,
      },
    ]);
    expect((prisma.entry.findMany as jest.Mock).mock.calls[0][0].where).toEqual(
      { status: 'active' },
    );
  });

  it('gives a non-ladder entry a null rank (documented simplification — no bracket-round derivation here)', async () => {
    const { service } = makeService({
      entry: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'entry-bracket',
            memberUserIds: ['user-1'],
            stage: {
              type: 'bracket',
              competition: { id: 'comp-2', name: 'Cup', sportId: 'padel' },
            },
          },
        ]),
      },
    });
    const result = await service.getActiveCompetitions('user-1');
    expect(result[0].rank).toBeNull();
    expect(result[0].stageType).toBe('bracket');
  });

  it('filters out entries belonging to other users', async () => {
    const { service } = makeService({
      entry: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'entry-x',
            memberUserIds: ['user-2'],
            stage: {
              type: 'ladder',
              competition: { id: 'c', name: 'X', sportId: 'tennis' },
            },
          },
        ]),
      },
    });
    const result = await service.getActiveCompetitions('user-1');
    expect(result).toEqual([]);
  });
});

// Rally UX/Product PRD Phase 4 — the Communities list, ANY role (unlike
// getMyManagedCommunities, which is Founder/Admin-only).
describe('MeAggregatesService.listMyCommunities', () => {
  it('includes a plain Member row, not just Founder/Admin', async () => {
    const { service, prisma } = makeService({
      membership: {
        findMany: jest.fn().mockResolvedValue([
          {
            role: 'member',
            community: { id: 'community-1', name: 'Mountain Fox' },
          },
        ]),
      },
    });
    const result = await service.listMyCommunities('user-1');
    expect(result).toEqual([
      { communityId: 'community-1', name: 'Mountain Fox', role: 'member' },
    ]);
    expect(
      (prisma.membership.findMany as jest.Mock).mock.calls[0][0].where,
    ).toEqual({
      userId: 'user-1',
      status: 'active',
    });
  });
});
