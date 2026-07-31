import { PrismaService } from '../prisma/prisma.service';
import { RealTelegramNotifier } from './real-telegram-notifier';

function makeNotifier(opts: {
  authMethod: { identifier: string } | null;
  user: { locale: string } | null;
}) {
  const prisma = {
    authMethod: { findFirst: jest.fn().mockResolvedValue(opts.authMethod) },
    user: { findUnique: jest.fn().mockResolvedValue(opts.user) },
  } as unknown as PrismaService;
  const queue = { add: jest.fn() };
  const notifier = new RealTelegramNotifier(
    prisma,
    queue as unknown as import('bullmq').Queue,
  );
  return { notifier, queue };
}

describe('RealTelegramNotifier', () => {
  it('is a no-op when the user has no linked Telegram account', async () => {
    const { notifier, queue } = makeNotifier({
      authMethod: null,
      user: { locale: 'en' },
    });
    await notifier.send('user1', 'notif_challenge_received', {
      challengeId: 'c1',
    });
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('enqueues a job with the telegram identifier, template, params, and real locale', async () => {
    const { notifier, queue } = makeNotifier({
      authMethod: { identifier: 'tg-123' },
      user: { locale: 'de' },
    });
    await notifier.send('user1', 'notif_challenge_received', {
      challengeId: 'c1',
    });
    expect(queue.add).toHaveBeenCalledWith('telegram-dm', {
      telegramUserId: 'tg-123',
      templateKey: 'notif_challenge_received',
      params: { challengeId: 'c1' },
      locale: 'de',
    });
  });
});
