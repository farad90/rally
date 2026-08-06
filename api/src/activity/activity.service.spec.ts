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
    like: {
      count: jest.fn().mockResolvedValue(0),
      findUnique: jest.fn().mockResolvedValue(null),
    },
    comment: { count: jest.fn().mockResolvedValue(0) },
    // B9 (Roadmap V2) — the 5 new card types' backing tables.
    event: { findUnique: jest.fn() },
    eventRsvp: {
      count: jest.fn().mockResolvedValue(0),
      findUnique: jest.fn().mockResolvedValue(null),
    },
    poll: { findUnique: jest.fn() },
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
const winnerUser = {
  name: 'Winner Name',
  initials: 'WN',
  tone: 'a1',
  avatarUrl: null,
};
const loserUser = {
  name: 'Loser Name',
  initials: 'LN',
  tone: 'a2',
  avatarUrl: null,
};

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
        fixtureId: 'fixture-1',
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
      avatarUrl: null,
      rank: 1,
      userId: 'user-winner',
    });
    expect(data.loser).toEqual({
      name: 'Loser Name',
      initials: 'LN',
      tone: 'a2',
      avatarUrl: null,
      rank: 4,
      userId: 'user-loser',
    });
    expect(data.sets).toEqual([{ a: 6, b: 4 }]);
    expect(data.competitionName).toBe('Metro Ladder');
    // v1 §11 — a Fixture-backed matchResult's matchRef is the real Fixture id.
    expect(data.matchRefType).toBe('fixture');
    expect(data.matchRef).toBe('fixture-1');
  });

  it('resolves a Friendly Match matchResult activity (v1 §8.2) with matchRefType "activity"', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-3',
      type: 'matchResult',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      competition: null,
      community: null,
      payload: {
        winnerUserId: 'user-winner',
        loserUserId: 'user-loser',
        scoreJson: { sets: [{ a: 6, b: 2 }] },
        friendly: true,
      },
    });
    (prisma.user.findUnique as jest.Mock)
      .mockResolvedValueOnce(winnerUser)
      .mockResolvedValueOnce(loserUser);

    const data = await service.getCardData('EVT-3');

    expect(data.matchRefType).toBe('activity');
    expect(data.matchRef).toBe('EVT-3');
    expect(data.winner?.userId).toBe('user-winner');
    expect(data.loser?.userId).toBe('user-loser');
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

  it('resolves a fixtureScheduled activity into entryA/entryB/scheduledAt (B9)', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-5',
      type: 'fixtureScheduled',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      competition: { name: 'Metro Ladder' },
      community: null,
      payload: {
        fixtureId: 'fixture-1',
        entryAId: 'entry-winner',
        entryBId: 'entry-loser',
        scheduledAt: '2026-02-01T18:00:00.000Z',
        venueId: 'venue-1',
        court: 'Court 2',
      },
    });
    (prisma.entry.findUnique as jest.Mock)
      .mockResolvedValueOnce(winnerEntry)
      .mockResolvedValueOnce(loserEntry);
    (prisma.user.findUnique as jest.Mock)
      .mockResolvedValueOnce(winnerUser)
      .mockResolvedValueOnce(loserUser);

    const data = await service.getCardData('EVT-5');

    expect(data.entryA?.name).toBe('Winner Name');
    expect(data.entryB?.name).toBe('Loser Name');
    expect(data.scheduledAt).toBe('2026-02-01T18:00:00.000Z');
    expect(data.venueId).toBe('venue-1');
    expect(data.court).toBe('Court 2');
  });

  it('resolves an announcement activity into title/body/author (B9)', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-6',
      type: 'announcement',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      competition: null,
      community: { name: 'Metro Club' },
      payload: {
        authorUserId: 'user-manager',
        title: 'Court closure',
        body: 'Courts 3-4 closed for resurfacing.',
      },
    });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      name: 'Manager Name',
      initials: 'MN',
      tone: 'a3',
      avatarUrl: null,
    });

    const data = await service.getCardData('EVT-6');

    expect(data.announcementTitle).toBe('Court closure');
    expect(data.announcementBody).toBe('Courts 3-4 closed for resurfacing.');
    expect(data.announcementAuthor?.name).toBe('Manager Name');
  });

  it('resolves a worldNews activity into headline/body/author (B9)', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-7',
      type: 'worldNews',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      competition: null,
      community: null,
      payload: {
        authorUserId: 'user-manager',
        headline: 'Semifinalists announced',
        body: 'A short summary.',
        url: 'https://example.com',
        imageUrl: null,
      },
    });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      name: 'Manager Name',
      initials: 'MN',
      tone: 'a3',
      avatarUrl: null,
    });

    const data = await service.getCardData('EVT-7');

    expect(data.newsHeadline).toBe('Semifinalists announced');
    expect(data.newsUrl).toBe('https://example.com');
    expect(data.newsAuthor?.name).toBe('Manager Name');
  });

  it('resolves an eventPosted activity into live Event + RSVP counts (B9)', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-8',
      type: 'eventPosted',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      competition: null,
      community: { name: 'Metro Club' },
      payload: { eventId: 'event-1' },
    });
    (prisma.event.findUnique as jest.Mock).mockResolvedValue({
      id: 'event-1',
      title: 'Sunset Padel Night',
      startAt: new Date('2026-02-01T17:00:00Z'),
      venueId: 'venue-1',
      court: null,
      capacity: 8,
    });
    (prisma.eventRsvp.count as jest.Mock).mockResolvedValue(6);
    (prisma.eventRsvp.findUnique as jest.Mock).mockResolvedValue({
      status: 'going',
    });

    const data = await service.getCardData('EVT-8');

    expect(data.eventTitle).toBe('Sunset Padel Night');
    expect(data.eventGoingCount).toBe(6);
    expect(data.eventCapacity).toBe(8);
    // getCardData has no viewer — eventMyRsvp stays null even though a
    // row exists, matching likedByMe's own "no viewer, always false"
    // convention for the unauthenticated headless card-render route.
    expect(data.eventMyRsvp).toBeNull();
  });

  it("resolves a poll activity into live vote tally + the viewer's own vote", async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-9',
      type: 'poll',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      competition: null,
      community: { name: 'Metro Club' },
      payload: { pollId: 'poll-1' },
    });
    (prisma.poll.findUnique as jest.Mock).mockResolvedValue({
      id: 'poll-1',
      question: 'When should the tournament start?',
      options: ['Friday', 'Saturday', 'Sunday'],
      endsAt: null,
      votes: [
        { userId: 'user-a', optionIndex: 0 },
        { userId: 'user-b', optionIndex: 0 },
        { userId: 'user-me', optionIndex: 1 },
      ],
    });

    const dataNoViewer = await service.getCardData('EVT-9');
    expect(dataNoViewer.pollCounts).toEqual([2, 1, 0]);
    expect(dataNoViewer.pollTotalVotes).toBe(3);
    expect(dataNoViewer.pollMyVote).toBeNull();
  });

  it('throws NotFoundException when the Activity itself does not exist', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(service.getCardData('EVT-missing')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('throws NotFoundException for a moderation-deleted Activity (Roadmap V2 C1)', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-DELETED',
      type: 'matchResult',
      createdAt: new Date(),
      competition: null,
      community: null,
      payload: {},
      deletedAt: new Date(),
      deletedBy: 'admin-1',
    });
    await expect(service.getCardData('EVT-DELETED')).rejects.toThrow(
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

describe('ActivityService.isEligibleForTelegramFanout (Roadmap V2 C1, Phase B)', () => {
  it('is eligible when the community has a linked group and telegramEnabled is true', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      communityId: 'community-1',
      community: { telegramGroupId: 'grp1', telegramEnabled: true },
    });
    await expect(service.isEligibleForTelegramFanout('EVT-1')).resolves.toBe(
      true,
    );
  });

  it('is NOT eligible when telegramEnabled is false, even with a linked group', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      communityId: 'community-1',
      community: { telegramGroupId: 'grp1', telegramEnabled: false },
    });
    await expect(service.isEligibleForTelegramFanout('EVT-1')).resolves.toBe(
      false,
    );
  });

  it('is NOT eligible when no group is linked', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      communityId: 'community-1',
      community: { telegramGroupId: null, telegramEnabled: true },
    });
    await expect(service.isEligibleForTelegramFanout('EVT-1')).resolves.toBe(
      false,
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

  it('returns an empty page for a user with no memberships/entries and no global news either', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.entry.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.activity.findMany as jest.Mock).mockResolvedValue([]);

    const page = await service.listMyFeed('user-nobody', { limit: 20 });

    expect(page).toEqual({ items: [], nextBefore: null });
  });

  it('excludes moderation-deleted activities from the query (Roadmap V2 C1)', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.entry.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.activity.findMany as jest.Mock).mockResolvedValue([]);

    await service.listMyFeed('user-nobody', { limit: 20 });

    const where = (prisma.activity.findMany as jest.Mock).mock.calls[0][0]
      .where;
    expect(where.deletedAt).toBeNull();
  });

  it(
    'B9 fix: a user with ZERO memberships and ZERO entries still sees a ' +
      'worldNews item — the pre-B9 early-return would have hidden it entirely',
    async () => {
      const { service, prisma } = makeService();
      (prisma.membership.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.entry.findMany as jest.Mock).mockResolvedValue([]);
      const newsActivity = {
        id: 'EVT-NEWS',
        type: 'worldNews',
        createdAt: new Date('2026-01-01T00:00:00Z'),
        communityId: null,
        competition: null,
        community: null,
        payload: {
          authorUserId: 'user-manager',
          headline: 'Global news item',
        },
      };
      (prisma.activity.findMany as jest.Mock).mockResolvedValueOnce([
        newsActivity,
      ]);
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        name: 'Manager Name',
        initials: 'MN',
        tone: 'a3',
        avatarUrl: null,
      });

      const page = await service.listMyFeed('user-nobody', { limit: 20 });

      expect(page.items.map((i) => i.id)).toEqual(['EVT-NEWS']);
    },
  );

  it("includes community activities (membership) and own personal activities, excludes a stranger's personal activity", async () => {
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
          ? {
              id: 'entry-winner',
              name: null,
              memberUserIds: ['user-me'],
              standingEntry: null,
            }
          : {
              id: 'entry-loser',
              name: null,
              memberUserIds: ['user-loser'],
              standingEntry: null,
            },
      ),
    );
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      name: 'Someone',
      initials: 'SO',
      tone: 'a1',
    });

    const page = await service.listMyFeed('user-me', { limit: 20 });

    const ids = page.items.map((i) => i.id);
    expect(ids).toContain('EVT-C1');
    expect(ids).toContain('EVT-P1');
    expect(ids).not.toContain('EVT-P2');
    expect(page.nextBefore).toBeNull();
  });
});
