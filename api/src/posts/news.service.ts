import { Injectable } from '@nestjs/common';
import { CommunitiesService } from '../communities/communities.service';
import { ActivityService } from '../activity/activity.service';
import { TelegramCardPosterService } from '../notifications/telegram-card-poster';

export interface CreateNewsInput {
  headline: string;
  body?: string;
  url?: string;
  imageUrl?: string;
}

/**
 * B9 (Roadmap V2) — News is the one card type with no natural community to
 * scope it to (user-confirmed product decision: platform-wide, visible to
 * everyone). There's no platform-admin role anywhere in this schema, so
 * the gate is "an active manager of ANY community" — the same authorship
 * bar as Announcement, just not tied to one specific community.
 */
@Injectable()
export class NewsService {
  constructor(
    private readonly communities: CommunitiesService,
    private readonly activity: ActivityService,
    private readonly cardPoster: TelegramCardPosterService,
  ) {}

  async create(userId: string, input: CreateNewsInput) {
    await this.communities.assertAnyPermission(userId, 'manage_news');
    const created = await this.activity.create({
      type: 'worldNews',
      payload: {
        authorUserId: userId,
        headline: input.headline,
        body: input.body,
        url: input.url,
        imageUrl: input.imageUrl,
      },
      // No communityId — a genuine platform-wide broadcast. Matches the
      // standing rule that an Activity with no communityRef never routes
      // to any Telegram group; enqueueIfEligible below naturally no-ops.
    });
    await this.cardPoster.enqueueIfEligible(created.id);
    return created;
  }
}
