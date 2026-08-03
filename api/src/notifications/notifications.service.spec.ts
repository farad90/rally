import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';
import { PushNotifier } from './push-notifier';
import { TelegramNotifier } from './telegram-notifier';
import { RealtimeGateway } from '../realtime/realtime.gateway';

function makeService(opts: {
  notifications?: Record<string, boolean>;
  hasLinkedTelegram: boolean;
  hasRegisteredPushToken?: boolean;
}) {
  const prisma = {
    user: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'user1',
        locale: 'en',
        notifications: opts.notifications ?? {
          challenges: true,
          messages: true,
          competitions: true,
          community: true,
        },
      }),
    },
    authMethod: {
      findFirst: jest
        .fn()
        .mockResolvedValue(
          opts.hasLinkedTelegram ? { identifier: 'tg-1' } : null,
        ),
    },
    pushToken: {
      findFirst: jest
        .fn()
        .mockResolvedValue(
          opts.hasRegisteredPushToken
            ? { token: 'ExponentPushToken[x]' }
            : null,
        ),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    notificationEvent: { create: jest.fn((args) => args.data) },
  } as unknown as PrismaService;
  const push = { send: jest.fn() } as unknown as PushNotifier;
  const telegram = { send: jest.fn() } as unknown as TelegramNotifier;
  const realtime = { emitToUser: jest.fn() } as unknown as RealtimeGateway;
  const service = new NotificationsService(prisma, push, telegram, realtime);
  return { service, prisma, push, telegram, realtime };
}

describe('NotificationsService.notify — Telegram channel auto-add', () => {
  it('does not attempt Telegram delivery when the user has no linked account', async () => {
    const { service, telegram } = makeService({ hasLinkedTelegram: false });
    const event = await service.notify(
      'user1',
      'challenges',
      'notif_challenge_received',
    );
    expect(telegram.send).not.toHaveBeenCalled();
    expect((event as { channels: string[] }).channels).toEqual(['in_app']);
  });

  it('automatically adds Telegram as an extra channel when the user has one linked', async () => {
    const { service, telegram } = makeService({ hasLinkedTelegram: true });
    const event = await service.notify(
      'user1',
      'challenges',
      'notif_challenge_received',
    );
    expect(telegram.send).toHaveBeenCalledWith(
      'user1',
      'notif_challenge_received',
      {},
    );
    expect((event as { channels: string[] }).channels).toEqual([
      'in_app',
      'telegram',
    ]);
  });

  it('does not duplicate telegram if the caller already requested it explicitly', async () => {
    const { service, telegram, prisma } = makeService({
      hasLinkedTelegram: true,
    });
    const event = await service.notify(
      'user1',
      'challenges',
      'notif_challenge_received',
      {},
      ['in_app', 'telegram'],
    );
    // The linked-account lookup is skipped entirely once telegram is
    // already explicitly requested — no redundant query.
    expect(prisma.authMethod.findFirst as jest.Mock).not.toHaveBeenCalled();
    expect(telegram.send).toHaveBeenCalledTimes(1);
    expect((event as { channels: string[] }).channels).toEqual([
      'in_app',
      'telegram',
    ]);
  });

  it('emits notification:new over the realtime gateway on top of writing the row (Roadmap V2 B12)', async () => {
    const { service, realtime } = makeService({ hasLinkedTelegram: false });
    const event = await service.notify(
      'user1',
      'challenges',
      'notif_challenge_received',
    );
    expect(realtime.emitToUser).toHaveBeenCalledWith(
      'user1',
      'notification:new',
      event,
    );
  });

  it('is a true no-op when the category is disabled in the recipient Settings', async () => {
    const { service, telegram, push, prisma, realtime } = makeService({
      hasLinkedTelegram: true,
      notifications: {
        challenges: false,
        messages: true,
        competitions: true,
        community: true,
      },
    });
    const event = await service.notify(
      'user1',
      'challenges',
      'notif_challenge_received',
    );
    expect(event).toBeNull();
    expect(telegram.send).not.toHaveBeenCalled();
    expect(push.send).not.toHaveBeenCalled();
    expect(prisma.notificationEvent.create as jest.Mock).not.toHaveBeenCalled();
    expect(realtime.emitToUser).not.toHaveBeenCalled();
  });
});

describe('NotificationsService.notify — push channel auto-add (Roadmap V2 A12/1.2)', () => {
  it('does not attempt push delivery when the user has no registered device', async () => {
    const { service, push } = makeService({
      hasLinkedTelegram: false,
      hasRegisteredPushToken: false,
    });
    const event = await service.notify(
      'user1',
      'challenges',
      'notif_challenge_received',
    );
    expect(push.send).not.toHaveBeenCalled();
    expect((event as { channels: string[] }).channels).toEqual(['in_app']);
  });

  it('automatically adds push as an extra channel when the user has a registered device', async () => {
    const { service, push } = makeService({
      hasLinkedTelegram: false,
      hasRegisteredPushToken: true,
    });
    const event = await service.notify(
      'user1',
      'challenges',
      'notif_challenge_received',
    );
    expect(push.send).toHaveBeenCalledWith(
      'user1',
      'notif_challenge_received',
      {},
    );
    expect((event as { channels: string[] }).channels).toEqual([
      'in_app',
      'push',
    ]);
  });

  it('does not duplicate push if the caller already requested it explicitly', async () => {
    const { service, push, prisma } = makeService({
      hasLinkedTelegram: false,
      hasRegisteredPushToken: true,
    });
    await service.notify(
      'user1',
      'challenges',
      'notif_challenge_received',
      {},
      ['in_app', 'push'],
    );
    expect(prisma.pushToken.findFirst as jest.Mock).not.toHaveBeenCalled();
    expect(push.send).toHaveBeenCalledTimes(1);
  });

  it('can add both telegram and push in the same call when both are available', async () => {
    const { service, push, telegram } = makeService({
      hasLinkedTelegram: true,
      hasRegisteredPushToken: true,
    });
    const event = await service.notify(
      'user1',
      'challenges',
      'notif_challenge_received',
    );
    expect(push.send).toHaveBeenCalledTimes(1);
    expect(telegram.send).toHaveBeenCalledTimes(1);
    expect((event as { channels: string[] }).channels).toEqual([
      'in_app',
      'telegram',
      'push',
    ]);
  });
});

describe('NotificationsService — push token registration', () => {
  it('registerPushToken upserts on the token itself', async () => {
    const { service, prisma } = makeService({ hasLinkedTelegram: false });
    await service.registerPushToken('user1', 'ExponentPushToken[abc]');
    expect(prisma.pushToken.upsert).toHaveBeenCalledWith({
      where: { token: 'ExponentPushToken[abc]' },
      create: { userId: 'user1', token: 'ExponentPushToken[abc]' },
      update: { userId: 'user1' },
    });
  });

  it('unregisterPushToken deletes the (userId, token) pair', async () => {
    const { service, prisma } = makeService({ hasLinkedTelegram: false });
    await service.unregisterPushToken('user1', 'ExponentPushToken[abc]');
    expect(prisma.pushToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user1', token: 'ExponentPushToken[abc]' },
    });
  });
});
