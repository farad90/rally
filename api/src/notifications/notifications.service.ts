import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PushNotifier } from './push-notifier';
import { TelegramNotifier } from './telegram-notifier';

export type NotificationChannelName = 'in_app' | 'push' | 'telegram';

// Matches src/store/auth.ts's NotificationCategory — a JSON-map key on
// User.notifications, not a Prisma enum (same shape as the frontend's
// Record<NotificationCategory, boolean> Settings toggles).
export type NotificationCategory =
  'challenges' | 'messages' | 'competitions' | 'community';

/**
 * i18n doc §8: template-key + params, rendered per-recipient locale at
 * delivery — never a baked string here. `category` is checked against the
 * recipient's Settings toggle (src/store/auth.ts's `notifications` map)
 * before writing anything; a disabled category is a true no-op, not a
 * suppressed-but-stored row.
 */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushNotifier,
    private readonly telegram: TelegramNotifier,
  ) {}

  async notify(
    userId: string,
    category: NotificationCategory,
    templateKey: string,
    params: Record<string, unknown> = {},
    channels: NotificationChannelName[] = ['in_app'],
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) return null;
    const prefs = user.notifications as Record<string, boolean>;
    if (prefs[category] === false) return null;

    const event = await this.prisma.notificationEvent.create({
      data: {
        userId,
        templateKey,
        params: params as unknown as Prisma.InputJsonValue,
        channels: channels,
      },
    });

    if (channels.includes('push'))
      await this.push.send(userId, templateKey, params);
    if (channels.includes('telegram'))
      await this.telegram.send(userId, templateKey, params);

    return event;
  }

  async listForUser(userId: string, unreadOnly = false) {
    return this.prisma.notificationEvent.findMany({
      where: { userId, ...(unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: 'desc' },
    });
  }

  async markRead(id: string, userId: string) {
    const event = await this.prisma.notificationEvent.findUnique({
      where: { id },
    });
    if (!event || event.userId !== userId) return null;
    return this.prisma.notificationEvent.update({
      where: { id },
      data: { readAt: new Date() },
    });
  }
}
