import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';

/**
 * Phase 4 (Comment/Like rules) — shared fan-out for both CommentsService
 * and LikesService, per the spec's rule:
 *   recipients = distinct([card.ownerId, ...previousCommentersOnThisCard]) - actorId
 * "card.ownerId" is realized as `ActivityService.getParticipantUserIds`
 * (there is no single-user `ownerId` column on Activity — a card can
 * represent two participants, e.g. a matchResult's winner+loser, so this
 * notifies all of them). Reuses `NotificationsService.notify` — the same
 * template-key+params pipeline every other notification in this codebase
 * goes through, not a parallel one.
 */
@Injectable()
export class EngagementNotifierService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
  ) {}

  async notifyCardEngagement(
    activityId: string,
    actorUserId: string,
    templateKey: string,
    params: Record<string, unknown>,
    exclude: Set<string> = new Set(),
  ): Promise<void> {
    const [ownerUserIds, previousCommenters] = await Promise.all([
      this.activity.getParticipantUserIds(activityId),
      this.prisma.comment.findMany({
        where: { activityId, deletedAt: null },
        distinct: ['authorId'],
        select: { authorId: true },
      }),
    ]);

    const recipients = new Set<string>(ownerUserIds);
    for (const c of previousCommenters) recipients.add(c.authorId);
    recipients.delete(actorUserId);
    // Instagram-style comments rebuild — a user already notified via a
    // more specific channel this same action fired (mentioned, or the
    // parent comment's own author on a reply) doesn't also get the
    // generic "someone commented on your card" notification for the
    // identical action.
    for (const userId of exclude) recipients.delete(userId);

    for (const userId of recipients) {
      // 'community' — the general social-interaction category (Settings'
      // four toggles are challenges|messages|competitions|community); a
      // like/comment isn't specific to any of the other three.
      await this.notifications.notify(userId, 'community', templateKey, params);
    }
  }

  /**
   * Instagram-style comments rebuild — the specific-recipient counterpart
   * to notifyCardEngagement above, for a comment-like, a reply-to-your-
   * comment, or a @mention: one or more KNOWN recipients, never derived
   * from card ownership/prior commenters. Same `notify()` pipeline, same
   * 'community' category, same self-notify guard.
   */
  async notifyUsers(
    userIds: Iterable<string>,
    actorUserId: string,
    templateKey: string,
    params: Record<string, unknown>,
  ): Promise<void> {
    for (const userId of new Set(userIds)) {
      if (userId === actorUserId) continue;
      await this.notifications.notify(userId, 'community', templateKey, params);
    }
  }
}
