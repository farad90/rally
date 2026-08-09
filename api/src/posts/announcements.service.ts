import { Injectable } from '@nestjs/common';
import { CommunitiesService } from '../communities/communities.service';
import { ActivityService } from '../activity/activity.service';
import { TelegramCardPosterService } from '../notifications/telegram-card-poster';

/**
 * B9 (Roadmap V2) — Announcement is the simplest of the 5 new card types:
 * no new model, content lives entirely in Activity.payload (mirrors how
 * matchResult stores its scoreJson directly rather than a parallel table).
 * No mass-notify on post, matching this codebase's existing restraint for
 * broadcast-style community content (membershipJoined/charterPublished
 * don't mass-notify either) — the feed itself is the delivery mechanism.
 */
@Injectable()
export class AnnouncementsService {
  constructor(
    private readonly communities: CommunitiesService,
    private readonly activity: ActivityService,
    private readonly cardPoster: TelegramCardPosterService,
  ) {}

  async create(
    communityId: string,
    userId: string,
    input: { title?: string; body: string },
  ) {
    await this.communities.assertPermission(
      communityId,
      userId,
      'manage_announcements',
    );
    const created = await this.activity.create({
      type: 'announcement',
      payload: {
        authorUserId: userId,
        title: input.title,
        body: input.body,
      },
      communityId,
    });
    await this.cardPoster.enqueueIfEligible(created.id);
    return created;
  }
}
