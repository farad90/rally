import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RsvpStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CommunitiesService } from '../communities/communities.service';
import { ActivityService } from '../activity/activity.service';
import { TelegramCardPosterService } from '../notifications/telegram-card-poster';

export interface CreateEventInput {
  title: string;
  sportId?: string;
  startAt: Date;
  venueId?: string;
  court?: string;
  capacity?: number;
  description?: string;
}

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly communities: CommunitiesService,
    private readonly activity: ActivityService,
    private readonly cardPoster: TelegramCardPosterService,
  ) {}

  async create(communityId: string, userId: string, input: CreateEventInput) {
    await this.communities.assertPermission(
      communityId,
      userId,
      'manage_events',
    );
    const event = await this.prisma.event.create({
      data: {
        communityId,
        createdByUserId: userId,
        title: input.title,
        sportId: input.sportId,
        startAt: input.startAt,
        venueId: input.venueId,
        court: input.court,
        capacity: input.capacity,
        description: input.description,
      },
    });
    const created = await this.activity.create({
      type: 'eventPosted',
      payload: { eventId: event.id },
      communityId,
    });
    await this.prisma.event.update({
      where: { id: event.id },
      data: { activityId: created.id },
    });
    await this.cardPoster.enqueueIfEligible(created.id);
    return event;
  }

  /**
   * Rally UX/Product PRD §8 — a dedicated Event page. Visibility mirrors
   * `CompetitionsService.list`'s own rule (an Event always has a
   * `communityId`, never standalone) via the new, shared
   * `CommunitiesService.assertCommunityViewable` — private-community
   * non-member gets a 403, the whole page inaccessible, not a redacted
   * view. Returns the same flat shape `list()` already establishes plus
   * the RSVP summary a detail page actually needs (going count, the
   * viewer's own status).
   */
  async getById(id: string, viewerUserId: string | null) {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: { community: { select: { name: true } } },
    });
    if (!event) throw new NotFoundException('Event not found');
    await this.communities.assertCommunityViewable(
      event.communityId,
      viewerUserId,
    );

    // Real like/comment counts for the page's own engagement surface —
    // reuses ActivityService.getCardDataForViewer (Phase 3, built for the
    // Match page) rather than re-deriving this here; every eventPosted
    // Activity carries the same engagementCounts every other card type
    // does. No activityId (a data quirk, not expected in practice — every
    // real create() path sets one) just means zero engagement to show.
    const [goingCount, myRsvp, engagement] = await Promise.all([
      this.prisma.eventRsvp.count({ where: { eventId: id, status: 'going' } }),
      viewerUserId
        ? this.prisma.eventRsvp.findUnique({
            where: { eventId_userId: { eventId: id, userId: viewerUserId } },
            select: { status: true },
          })
        : Promise.resolve(null),
      event.activityId
        ? this.activity.getCardDataForViewer(event.activityId, viewerUserId)
        : Promise.resolve(null),
    ]);

    return {
      id: event.id,
      title: event.title,
      description: event.description,
      sportId: event.sportId,
      startAt: event.startAt,
      venueId: event.venueId,
      court: event.court,
      capacity: event.capacity,
      communityId: event.communityId,
      communityName: event.community.name,
      activityId: event.activityId,
      goingCount,
      myRsvp: myRsvp?.status ?? null,
      likesCount: engagement?.likesCount ?? 0,
      commentsCount: engagement?.commentsCount ?? 0,
      likedByMe: engagement?.likedByMe ?? false,
    };
  }

  /**
   * Hard capacity cap, no waitlist tier (documented scope boundary — see
   * ROADMAP-V2.md's B9 entry; competition registration's fuller
   * open/invite/approval + waitlist machinery in registration.service.ts
   * is Entry/competition-specific and materially bigger than what Event
   * attendance needs). Any active member of the event's own community may
   * RSVP; switching between going/notGoing is always allowed via upsert —
   * only a NEW "going" RSVP against a full event is rejected.
   */
  async rsvp(eventId: string, userId: string, status: RsvpStatus) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException('Event not found');

    const membership = await this.prisma.membership.findUnique({
      where: {
        communityId_userId: { communityId: event.communityId, userId },
      },
    });
    if (!membership || membership.status !== 'active') {
      throw new ForbiddenException(
        "Only an active member of this event's community can RSVP",
      );
    }

    if (status === 'going' && event.capacity != null) {
      const existing = await this.prisma.eventRsvp.findUnique({
        where: { eventId_userId: { eventId, userId } },
      });
      if (existing?.status !== 'going') {
        const goingCount = await this.prisma.eventRsvp.count({
          where: { eventId, status: 'going' },
        });
        if (goingCount >= event.capacity) {
          throw new BadRequestException('This event is full');
        }
      }
    }

    return this.prisma.eventRsvp.upsert({
      where: { eventId_userId: { eventId, userId } },
      create: { eventId, userId, status },
      update: { status },
    });
  }

  /**
   * Roadmap V2 follow-up — the "search/browse events" endpoint that never
   * existed (Explore's Events section had been a hardcoded mock since B8,
   * per that section's own doc comment: "no backend Event... directory
   * exists"). Same visibility rule as CompetitionsService.list: a public-
   * community event is always discoverable, a private-community one only
   * for an active member — Event always has a communityId (unlike
   * Competition/Venue), so there's no "standalone, always public" case
   * here. Upcoming events only (past ones aren't worth surfacing in a
   * discovery search).
   */
  async list(
    viewerUserId: string | null,
    opts: { q?: string; communityId?: string; sportId?: string } = {},
  ) {
    let myCommunityIds: string[] = [];
    if (viewerUserId) {
      const memberships = await this.prisma.membership.findMany({
        where: { userId: viewerUserId, status: 'active' },
        select: { communityId: true },
      });
      myCommunityIds = memberships.map((m) => m.communityId);
    }

    const events = await this.prisma.event.findMany({
      where: {
        startAt: { gte: new Date() },
        ...(opts.q
          ? { title: { contains: opts.q, mode: 'insensitive' as const } }
          : {}),
        ...(opts.communityId ? { communityId: opts.communityId } : {}),
        ...(opts.sportId ? { sportId: opts.sportId } : {}),
        OR: [
          { community: { visibility: 'public' } },
          ...(myCommunityIds.length
            ? [{ communityId: { in: myCommunityIds } }]
            : []),
        ],
      },
      include: { community: { select: { name: true } } },
      orderBy: { startAt: 'asc' },
      take: 50,
    });

    return events.map((e) => ({
      id: e.id,
      title: e.title,
      sportId: e.sportId,
      startAt: e.startAt,
      venueId: e.venueId,
      court: e.court,
      capacity: e.capacity,
      communityId: e.communityId,
      communityName: e.community.name,
    }));
  }
}
