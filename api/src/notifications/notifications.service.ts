import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PushNotifier } from './push-notifier';
import { TelegramNotifier } from './telegram-notifier';
import { RealtimeGateway } from '../realtime/realtime.gateway';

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
    private readonly realtime: RealtimeGateway,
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

    // Telegram doc §1: "the notification pipeline... +Telegram DM as a
    // channel" — a linked Telegram account is an always-on extra channel,
    // not something each of the ~6 call sites across the codebase has to
    // remember to opt into per notification type. `channels` stores what
    // was ACTUALLY attempted, not just what the caller declared.
    const hasLinkedTelegram =
      !channels.includes('telegram') &&
      (await this.prisma.authMethod.findFirst({
        where: { userId, type: 'telegram' },
      })) !== null;
    // Roadmap V2 A12/1.2 — same reasoning as Telegram above, and closes a
    // real gap confirmed by grep before this change: no `notify()` call
    // site anywhere in the codebase ever passed `'push'` in `channels`,
    // so RealPushNotifier would otherwise never actually fire for any of
    // the ~6 real notification call sites. A registered device (see
    // push-token.controller.ts) is an always-on extra channel, exactly
    // like a linked Telegram account.
    const hasRegisteredPushToken =
      !channels.includes('push') &&
      (await this.prisma.pushToken.findFirst({ where: { userId } })) !== null;
    const effectiveChannels = [
      ...channels,
      ...(hasLinkedTelegram ? ['telegram' as const] : []),
      ...(hasRegisteredPushToken ? ['push' as const] : []),
    ];

    const event = await this.prisma.notificationEvent.create({
      data: {
        userId,
        templateKey,
        params: params as unknown as Prisma.InputJsonValue,
        channels: effectiveChannels,
      },
    });

    if (effectiveChannels.includes('push'))
      await this.push.send(userId, templateKey, params);
    if (effectiveChannels.includes('telegram'))
      await this.telegram.send(userId, templateKey, params);

    // Roadmap V2 B12 — real-time push over the socket, on top of (never
    // instead of) the row this method already wrote; GET /me/notifications
    // stays the source of truth a client re-syncs from on reconnect.
    this.realtime.emitToUser(userId, 'notification:new', event);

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

  /**
   * Roadmap V2 A12/1.2 — registers a device's Expo push token. Upserts on
   * the token itself (globally unique — see PushToken's own schema
   * comment), not on (userId, token): the same physical device
   * reinstalling under a different Rally account must end up pointing at
   * the NEW user, not keep two rows or silently stay attached to the old
   * account.
   */
  async registerPushToken(userId: string, token: string) {
    return this.prisma.pushToken.upsert({
      where: { token },
      create: { userId, token },
      update: { userId },
    });
  }

  /** Best-effort — a token that was never registered (already removed,
   *  typo, etc.) is a silent no-op, not an error; the caller (typically
   *  logout) doesn't need to know either way. */
  async unregisterPushToken(userId: string, token: string) {
    await this.prisma.pushToken.deleteMany({ where: { userId, token } });
  }
}
