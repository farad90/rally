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
    await this.communities.assertManager(communityId, userId);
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
}
