import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from './activity.service';

function makeService(overrides: Record<string, unknown> = {}) {
  const prisma = {
    activity: { findUnique: jest.fn(), findMany: jest.fn() },
    entry: { findUnique: jest.fn(), findMany: jest.fn() },
    user: { findUnique: jest.fn() },
    challenge: { findUnique: jest.fn() },
    membership: { findMany: jest.fn() },
    // Phase 4 (Comment/Like rules) — engagementCounts() reads these on
    // every buildCardData call now; default to zero engagement so the
    // pre-existing card-shape assertions above don't need to know about
    // likes/comments at all.
    like: { count: jest.fn().mockResolvedValue(0), findUnique: jest.fn().mockResolvedValue(null) },
    comment: { count: jest.fn().mockResolvedValue(0) },
    ...overrides,
  } as unknown as PrismaService;
  return { service: new ActivityService(prisma), prisma };
}

const winnerEntry = {
  id: 'entry-winner',
  name: null,
  memberUserIds: ['user-winner'],
  standingEntry: { rank: 1 },
};
const loserEntry = {
  id: 'entry-loser',
  name: null,
  memberUserIds: ['user-loser'],
  standingEntry: { rank: 4 },
};
const winnerUser = { name: 'Winner Name', initials: 'WN', tone: 'a1' };
const loserUser = { name: 'Loser Name', initials: 'LN', tone: 'a2' };

describe('ActivityService.getCardData', () => {
  it('resolves a matchResult activity into winner/loser/sets', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-1',
      type: 'matchResult',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      competition: { name: 'Metro Ladder' },
      community: null,
      payload: {
        winnerEntryId: 'entry-winner',
        loserEntryId: 'entry-loser',
        scoreJson: { sets: [{ a: 6, b: 4 }] },
      },
    });
    (prisma.entry.findUnique as jest.Mock)
      .mockResolvedValueOnce(winnerEntry)
      .mockResolvedValueOnce(loserEntry);
    (prisma.user.findUnique as jest.Mock)
      .mockResolvedValueOnce(winnerUser)
      .mockResolvedValueOnce(loserUser);

    const data = await service.getCardData('EVT-1');

    expect(data.winner).toEqual({
      name: 'Winner Name',
      initials: 'WN',
      tone: 'a1',
      rank: 1,
    });
    expect(data.loser).toEqual({
      name: 'Loser Name',
      initials: 'LN',
      tone: 'a2',
      rank: 4,
    });
    expect(data.sets).toEqual([{ a: 6, b: 4 }]);
    expect(data.competitionName).toBe('Metro Ladder');
  });

  it('resolves a challengeIssued activity into challenger/challenged/respondBy', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-2',
      type: 'challengeIssued',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      competition: { name: 'Metro Ladder' },
      community: null,
      payload: {
        challengeId: 'c1',
        challengerEntryId: 'entry-winner',
        challengedEntryId: 'entry-loser',
      },
    });
    (prisma.entry.findUnique as jest.Mock)
      .mockResolvedValueOnce(winnerEntry)
      .mockResolvedValueOnce(loserEntry);
    (prisma.user.findUnique as jest.Mock)
      .mockResolvedValueOnce(winnerUser)
      .mockResolvedValueOnce(loserUser);
    (prisma.challenge.findUnique as jest.Mock).mockResolvedValue({
      respondBy: new Date('2026-01-02T00:00:00Z'),
    });

    const data = await service.getCardData('EVT-2');

    expect(data.challenger?.name).toBe('Winner Name');
    expect(data.challenged?.name).toBe('Loser Name');
    expect(data.respondBy).toBe('2026-01-02T00:00:00.000Z');
  });

  it('throws NotFoundException when the Activity itself does not exist', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(service.getCardData('EVT-missing')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('throws NotFoundException (not a 500) when a referenced Entry was deleted', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-3',
      type: 'matchResult',
      createdAt: new Date(),
      competition: { name: 'Metro Ladder' },
      community: null,
      payload: {
        winnerEntryId: 'gone',
        loserEntryId: 'entry-loser',
        scoreJson: { sets: [] },
      },
    });
    (prisma.entry.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(service.getCardData('EVT-3')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('throws BadRequestException for an activity type with no card renderer', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-4',
      type: 'membershipJoined',
      createdAt: new Date(),
      competition: null,
      community: null,
      payload: {},
    });
    await expect(service.getCardData('EVT-4')).rejects.toThrow(
      BadRequestException,
    );
  });
});

describe('ActivityService.listMyFeed', () => {
  const communityActivity = {
    id: 'EVT-C1',
    type: 'matchResult',
    createdAt: new Date('2026-01-03T00:00:00Z'),
    communityId: 'community-1',
    competition: { name: 'Metro Ladder' },
    community: { name: 'Metro Club' },
    payload: {
      winnerEntryId: 'entry-winner',
      loserEntryId: 'entry-loser',
      scoreJson: { sets: [{ a: 6, b: 4 }] },
    },
  };
  const myPersonalActivity = {
    id: 'EVT-P1',
    type: 'matchResult',
    createdAt: new Date('2026-01-02T00:00:00Z'),
    communityId: null,
    competition: { name: 'Friendly Match' },
    community: null,
    payload: {
      winnerEntryId: 'entry-winner',
      loserEntryId: 'entry-loser',
      scoreJson: { sets: [{ a: 6, b: 2 }] },
    },
  };
  const strangersPersonalActivity = {
    id: 'EVT-P2',
    type: 'matchResult',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    communityId: null,
    competition: { name: 'Someone Else' },
    community: null,
    payload: {
      winnerEntryId: 'entry-stranger-a',
      loserEntryId: 'entry-stranger-b',
      scoreJson: { sets: [] },
    },
  };

  it('returns an empty page for a user with no memberships and no entries', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.entry.findMany as jest.Mock).mockResolvedValue([]);

    const page = await service.listMyFeed('user-nobody', { limit: 20 });

    expect(page).toEqual({ items: [], nextBefore: null });
    expect(prisma.activity.findMany).not.toHaveBeenCalled();
  });

  it('includes community activities (membership) and own personal activities, excludes a stranger\'s personal activity', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findMany as jest.Mock).mockResolvedValue([
      { communityId: 'community-1' },
    ]);
    (prisma.entry.findMany as jest.Mock).mockResolvedValue([
      { id: 'entry-winner', memberUserIds: ['user-me'] },
      { id: 'entry-loser', memberUserIds: ['user-loser'] },
    ]);
    (prisma.activity.findMany as jest.Mock).mockResolvedValueOnce([
      communityActivity,
      myPersonalActivity,
      strangersPersonalActivity,
    ]);
    (prisma.entry.findUnique as jest.Mock).mockImplementation(({ where }) =>
      Promise.resolve(
        where.id === 'entry-winner'
          ? { id: 'entry-winner', name: null, memberUserIds: ['user-me'], standingEntry: null }
          : { id: 'entry-loser', name: null, memberUserIds: ['user-loser'], standingEntry: null },
      ),
    );
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      name: 'Someone', initials: 'SO', tone: 'a1',
    });

    const page = await service.listMyFeed('user-me', { limit: 20 });

    const ids = page.items.map((i) => i.id);
    expect(ids).toContain('EVT-C1');
    expect(ids).toContain('EVT-P1');
    expect(ids).not.toContain('EVT-P2');
    expect(page.nextBefore).toBeNull();
  });
});
