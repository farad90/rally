import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import {
  ActivityCardData,
  ActivityService,
} from '../activity/activity.service';
import { composeCaption } from './card-caption';

export const TELEGRAM_CARD_QUEUE = 'telegram-card-posts';

export interface TelegramCardJob {
  activityId: string;
  groupId: string;
  groupLanguage: string;
  captionText: string;
}

/**
 * Stage 8 Phase B deliverable 2 — the card-image counterpart to
 * RealTelegramNotifier: same BullMQ setup, same "enqueue here, bot/
 * consumes and acts" split. Not injected into ActivityService itself (that
 * would make ActivityModule depend on BullMQ for every caller, including
 * ones that never touch Telegram) — callers that create a card-eligible
 * Activity (results.service.ts, challenges.service.ts) call
 * `enqueueIfEligible()` right after `activity.create()`, the same place
 * they already call `notifications.notify()` for DMs.
 */
@Injectable()
export class TelegramCardPosterService {
  private readonly logger = new Logger(TelegramCardPosterService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    @InjectQueue(TELEGRAM_CARD_QUEUE) private readonly queue: Queue,
  ) {}

  async enqueueIfEligible(activityId: string): Promise<void> {
    const eligible =
      await this.activity.isEligibleForTelegramFanout(activityId);
    if (!eligible) return;

    let cardData: ActivityCardData;
    try {
      cardData = await this.activity.getCardData(activityId);
    } catch (err) {
      // Eligible for fan-out (has a routable community + enabled group)
      // but no card renderer exists for this activity type yet
      // (rankingChanged, membershipJoined, ...) — not every eligible
      // Activity gets a Telegram post, only the ones with a real card.
      if (err instanceof BadRequestException) return;
      throw err;
    }

    const activityRow = await this.prisma.activity.findUniqueOrThrow({
      where: { id: activityId },
      include: { community: true },
    });
    const groupId = activityRow.community?.telegramGroupId;
    if (!groupId) return; // isEligibleForTelegramFanout already checked this, but keep TS honest

    const groupLanguage = activityRow.community?.telegramGroupLanguage ?? 'en';
    const captionText = composeCaption(cardData, groupLanguage);

    await this.queue.add('telegram-card-post', {
      activityId,
      groupId,
      groupLanguage,
      captionText,
    } satisfies TelegramCardJob);
    this.logger.debug(
      `Enqueued card post for ${activityId} -> group ${groupId}`,
    );
  }
}
