import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { composeCharterCaption } from './charter-caption';

export const TELEGRAM_CHARTER_QUEUE = 'telegram-charter-posts';

export interface TelegramCharterJob {
  competitionId: string;
  groupId: string;
  groupLanguage: string;
  captionText: string;
}

/**
 * v2.3 §3's charter counterpart to TelegramCardPosterService — same
 * "enqueue here, bot/ renders and posts" split, same BullMQ setup. Not
 * folded into TelegramCardPosterService itself: a charter attaches a PDF
 * document to a competition, not an image to an Activity's card data, so
 * the job shape (competitionId, not activityId) and the bot-side render
 * step (page.pdf(), not a card screenshot) genuinely differ.
 */
@Injectable()
export class TelegramCharterPosterService {
  private readonly logger = new Logger(TelegramCharterPosterService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    @InjectQueue(TELEGRAM_CHARTER_QUEUE) private readonly queue: Queue,
  ) {}

  async enqueueIfEligible(
    charterActivityId: string,
    competitionId: string,
  ): Promise<void> {
    const eligible =
      await this.activity.isEligibleForTelegramFanout(charterActivityId);
    if (!eligible) return;

    const [activityRow, competition] = await Promise.all([
      this.prisma.activity.findUniqueOrThrow({
        where: { id: charterActivityId },
        include: { community: true },
      }),
      this.prisma.competition.findUniqueOrThrow({
        where: { id: competitionId },
        select: { name: true },
      }),
    ]);
    const groupId = activityRow.community?.telegramGroupId;
    if (!groupId) return; // isEligibleForTelegramFanout already checked this, but keep TS honest

    const groupLanguage = activityRow.community?.telegramGroupLanguage ?? 'en';
    const captionText = composeCharterCaption(competition.name, groupLanguage);

    await this.queue.add('telegram-charter-post', {
      competitionId,
      groupId,
      groupLanguage,
      captionText,
    } satisfies TelegramCharterJob);
    this.logger.debug(
      `Enqueued charter post for competition ${competitionId} -> group ${groupId}`,
    );
  }
}
