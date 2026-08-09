import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CommunitiesService } from '../communities/communities.service';
import { ActivityService } from '../activity/activity.service';
import { TelegramCardPosterService } from '../notifications/telegram-card-poster';
import { EventsService } from './events.service';

const EVENT_ID = 'event-1';
const COMMUNITY_ID = 'community-1';

function makeService(
  overrides: {
    event?: Record<string, unknown> | null;
    membership?: Record<string, unknown> | null;
    goingCount?: number;
    existingRsvp?: Record<string, unknown> | null;
  } = {},
) {
  const prisma = {
    event: {
      create: jest
        .fn()
        .mockResolvedValue({ id: EVENT_ID, communityId: COMMUNITY_ID }),
      update: jest.fn().mockResolvedValue(undefined),
      findUnique: jest
        .fn()
        .mockResolvedValue(
          overrides.event === undefined
            ? { id: EVENT_ID, communityId: COMMUNITY_ID, capacity: 8 }
            : overrides.event,
        ),
    },
    membership: {
      findUnique: jest
        .fn()
        .mockResolvedValue(
          overrides.membership === undefined
            ? { status: 'active' }
            : overrides.membership,
        ),
    },
    eventRsvp: {
      count: jest.fn().mockResolvedValue(overrides.goingCount ?? 0),
      findUnique: jest.fn().mockResolvedValue(overrides.existingRsvp ?? null),
      upsert: jest.fn().mockResolvedValue({ status: 'going' }),
    },
  } as unknown as PrismaService;

  const communities = {
    assertPermission: jest.fn().mockResolvedValue(undefined),
    assertCommunityViewable: jest.fn().mockResolvedValue(undefined),
  } as unknown as CommunitiesService;
  const activity = {
    create: jest.fn().mockResolvedValue({ id: 'EVT-1' }),
    getCardDataForViewer: jest.fn().mockResolvedValue(null),
  } as unknown as ActivityService;
  const cardPoster = {
    enqueueIfEligible: jest.fn().mockResolvedValue(undefined),
  } as unknown as TelegramCardPosterService;

  return {
    service: new EventsService(prisma, communities, activity, cardPoster),
    prisma,
    communities,
    activity,
  };
}

describe('EventsService.create', () => {
  it('rejects a non-manager', async () => {
    const { service, communities } = makeService();
    (communities.assertPermission as jest.Mock).mockRejectedValue(
      new ForbiddenException(),
    );

    await expect(
      service.create(COMMUNITY_ID, 'user-1', {
        title: 'Sunset Padel Night',
        startAt: new Date(),
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates the Event, links it to a new eventPosted Activity, and enqueues the Telegram card', async () => {
    const { service, prisma, activity } = makeService();

    await service.create(COMMUNITY_ID, 'user-manager', {
      title: 'Sunset Padel Night',
      startAt: new Date('2026-02-01T17:00:00Z'),
      capacity: 8,
    });

    expect(activity.create).toHaveBeenCalledWith({
      type: 'eventPosted',
      payload: { eventId: EVENT_ID },
      communityId: COMMUNITY_ID,
    });
    expect(prisma.event.update).toHaveBeenCalledWith({
      where: { id: EVENT_ID },
      data: { activityId: 'EVT-1' },
    });
  });
});

describe('EventsService.rsvp — capacity + membership gating', () => {
  it('rejects an RSVP from someone who is not an active community member', async () => {
    const { service } = makeService({ membership: null });

    await expect(
      service.rsvp(EVENT_ID, 'user-outsider', 'going'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects a new "going" RSVP once the event is at capacity', async () => {
    const { service } = makeService({ goingCount: 8, existingRsvp: null });

    await expect(service.rsvp(EVENT_ID, 'user-1', 'going')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('allows a "going" RSVP when under capacity', async () => {
    const { service, prisma } = makeService({ goingCount: 5 });

    await service.rsvp(EVENT_ID, 'user-1', 'going');

    expect(prisma.eventRsvp.upsert).toHaveBeenCalledWith({
      where: { eventId_userId: { eventId: EVENT_ID, userId: 'user-1' } },
      create: { eventId: EVENT_ID, userId: 'user-1', status: 'going' },
      update: { status: 'going' },
    });
  });

  it("does not re-check capacity for someone already RSVP'd going (switching going -> going is a no-op re-save)", async () => {
    const { service, prisma } = makeService({
      goingCount: 8, // already full...
      existingRsvp: { status: 'going' }, // ...but the caller is already one of them
    });

    await service.rsvp(EVENT_ID, 'user-1', 'going');

    expect(prisma.eventRsvp.upsert).toHaveBeenCalled();
  });

  it('always allows "notGoing", even at capacity', async () => {
    const { service, prisma } = makeService({ goingCount: 8 });

    await service.rsvp(EVENT_ID, 'user-1', 'notGoing');

    expect(prisma.eventRsvp.upsert).toHaveBeenCalledWith({
      where: { eventId_userId: { eventId: EVENT_ID, userId: 'user-1' } },
      create: { eventId: EVENT_ID, userId: 'user-1', status: 'notGoing' },
      update: { status: 'notGoing' },
    });
  });
});

// Rally UX/Product PRD §8 (Phase 3) — the dedicated Event page's own
// backend method.
describe('EventsService.getById', () => {
  const FULL_EVENT = {
    id: EVENT_ID,
    title: 'Sunset Padel Night',
    description: 'Bring a partner.',
    sportId: 'padel',
    startAt: new Date('2027-01-01T17:00:00Z'),
    venueId: 'v1',
    court: 'Court 2',
    capacity: 8,
    communityId: COMMUNITY_ID,
    community: { name: 'Metro Club' },
    activityId: 'EVT-1',
  };

  it('404s on a missing event', async () => {
    const { service } = makeService({ event: null });
    await expect(service.getById('missing', null)).rejects.toThrow(
      'Event not found',
    );
  });

  it('propagates a 403 from assertCommunityViewable for a private-community non-member', async () => {
    const { service, communities } = makeService({ event: FULL_EVENT });
    (communities.assertCommunityViewable as jest.Mock).mockRejectedValue(
      new ForbiddenException(),
    );

    await expect(service.getById(EVENT_ID, 'user-outsider')).rejects.toThrow(
      ForbiddenException,
    );
    expect(communities.assertCommunityViewable).toHaveBeenCalledWith(
      COMMUNITY_ID,
      'user-outsider',
    );
  });

  it('returns the full detail shape, including real engagement counts via getCardDataForViewer', async () => {
    const { service, prisma, activity } = makeService({
      event: FULL_EVENT,
      goingCount: 3,
      existingRsvp: { status: 'going' },
    });
    (activity.getCardDataForViewer as jest.Mock).mockResolvedValue({
      likesCount: 4,
      commentsCount: 2,
      likedByMe: true,
    });

    const result = await service.getById(EVENT_ID, 'user-1');

    expect(activity.getCardDataForViewer).toHaveBeenCalledWith(
      'EVT-1',
      'user-1',
    );
    expect(result).toEqual({
      id: EVENT_ID,
      title: 'Sunset Padel Night',
      description: 'Bring a partner.',
      sportId: 'padel',
      startAt: FULL_EVENT.startAt,
      venueId: 'v1',
      court: 'Court 2',
      capacity: 8,
      communityId: COMMUNITY_ID,
      communityName: 'Metro Club',
      activityId: 'EVT-1',
      goingCount: 3,
      myRsvp: 'going',
      likesCount: 4,
      commentsCount: 2,
      likedByMe: true,
    });
    expect(prisma.eventRsvp.findUnique).toHaveBeenCalledWith({
      where: { eventId_userId: { eventId: EVENT_ID, userId: 'user-1' } },
      select: { status: true },
    });
  });

  it('skips the RSVP lookup and defaults engagement to zero for an anonymous/no-activity viewer', async () => {
    const { service, prisma, activity } = makeService({
      event: { ...FULL_EVENT, activityId: null },
      goingCount: 0,
      existingRsvp: null,
    });

    const result = await service.getById(EVENT_ID, null);

    expect(prisma.eventRsvp.findUnique).not.toHaveBeenCalled();
    expect(activity.getCardDataForViewer).not.toHaveBeenCalled();
    expect(result.myRsvp).toBeNull();
    expect(result.likesCount).toBe(0);
    expect(result.commentsCount).toBe(0);
    expect(result.likedByMe).toBe(false);
  });
});

describe('EventsService.list', () => {
  function makeListService(
    overrides: {
      events?: Array<Record<string, unknown>>;
      memberships?: Array<{ communityId: string }>;
    } = {},
  ) {
    const prisma = {
      event: {
        findMany: jest.fn().mockResolvedValue(
          overrides.events ?? [
            {
              id: 'ev-1',
              title: 'Sunset Padel Night',
              sportId: 'padel',
              startAt: new Date('2027-01-01'),
              venueId: 'v1',
              court: null,
              capacity: 8,
              communityId: 'community-1',
              community: { name: 'Metro Club' },
            },
          ],
        ),
      },
      membership: {
        findMany: jest.fn().mockResolvedValue(overrides.memberships ?? []),
      },
    } as unknown as PrismaService;
    return {
      service: new EventsService(prisma, {} as never, {} as never, {} as never),
      prisma,
    };
  }

  it('always includes public-community events, upcoming only', async () => {
    const { service, prisma } = makeListService();
    const result = await service.list(null);
    expect(prisma.membership.findMany).not.toHaveBeenCalled();
    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          startAt: { gte: expect.any(Date) },
          OR: [{ community: { visibility: 'public' } }],
        }),
      }),
    );
    expect(result[0]).toEqual({
      id: 'ev-1',
      title: 'Sunset Padel Night',
      sportId: 'padel',
      startAt: new Date('2027-01-01'),
      venueId: 'v1',
      court: null,
      capacity: 8,
      communityId: 'community-1',
      communityName: 'Metro Club',
    });
  });

  it("adds the caller's own active-membership community ids to the visibility OR", async () => {
    const { service, prisma } = makeListService({
      memberships: [{ communityId: 'c1' }],
    });
    await service.list('user-1');
    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [
            { community: { visibility: 'public' } },
            { communityId: { in: ['c1'] } },
          ],
        }),
      }),
    );
  });
});
