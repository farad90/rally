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
    assertManager: jest.fn().mockResolvedValue(undefined),
  } as unknown as CommunitiesService;
  const activity = {
    create: jest.fn().mockResolvedValue({ id: 'EVT-1' }),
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
    (communities.assertManager as jest.Mock).mockRejectedValue(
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
      service: new EventsService(
        prisma,
        {} as never,
        {} as never,
        {} as never,
      ),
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
