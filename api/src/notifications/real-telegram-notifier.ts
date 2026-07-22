import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { TelegramNotifier } from './telegram-notifier';

export const TELEGRAM_NOTIFICATIONS_QUEUE = 'telegram-notifications';

export interface TelegramNotificationJob {
  telegramUserId: string;
  templateKey: string;
  params: Record<string, unknown>;
  locale: string;
}

/**
 * Stage 8 deliverable 4 — real Telegram DM delivery via the existing
 * Redis/BullMQ setup (the same one `DeadlinesService` already uses, not a
 * second queue system). This service only enqueues; the bot service runs
 * the worker that actually calls `bot.api.sendMessage` and renders the
 * localized text (i18n doc §8: template key + params, rendered per-
 * recipient locale AT DELIVERY — the backend never bakes a string here).
 *
 * A no-op, not an error, when the target user has no linked Telegram
 * account — there's nowhere to deliver to. Never blocks the caller's
 * request on Redis/delivery latency; `queue.add()` returns as soon as the
 * job is persisted.
 */
@Injectable()
export class RealTelegramNotifier extends TelegramNotifier {
  private readonly logger = new Logger(RealTelegramNotifier.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(TELEGRAM_NOTIFICATIONS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async send(
    userId: string,
    templateKey: string,
    params: Record<string, unknown>,
  ): Promise<void> {
    const [authMethod, user] = await Promise.all([
      this.prisma.authMethod.findFirst({
        where: { userId, type: 'telegram' },
      }),
      this.prisma.user.findUnique({ where: { id: userId } }),
    ]);
    if (!authMethod || !user) {
      this.logger.debug(
        `No linked Telegram account for user ${userId} — skipping "${templateKey}"`,
      );
      return;
    }

    await this.queue.add('telegram-dm', {
      telegramUserId: authMethod.identifier,
      templateKey,
      params,
      locale: user.locale,
    } satisfies TelegramNotificationJob);
  }
}
