import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  ActivityService,
  ActivityCardData,
} from '../activity/activity.service';
import { TelegramCardPosterService } from './telegram-card-poster';

function makeService(opts: {
  eligible: boolean;
  cardData?: ActivityCardData | 'unsupported';
  community?: {
    telegramGroupId: string | null;
    telegramGroupLanguage: string | null;
  } | null;
}) {
  const activity = {
    isEligibleForTelegramFanout: jest.fn().mockResolvedValue(opts.eligible),
    getCardData:
      opts.cardData === 'unsupported'
        ? jest.fn().mockRejectedValue(new BadRequestException('nope'))
        : jest.fn().mockResolvedValue(opts.cardData),
  } as unknown as ActivityService;
  const prisma = {
    activity: {
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ community: opts.community }),
    },
  } as unknown as PrismaService;
  const queue = { add: jest.fn() };
  const service = new TelegramCardPosterService(
    prisma,
    activity,
    queue as unknown as import('bullmq').Queue,
  );
  return { service, queue };
}

const cardData: ActivityCardData = {
  id: 'EVT-1',
  type: 'matchResult',
  createdAt: '2026-01-01T00:00:00.000Z',
  competitionName: 'Metro Ladder',
  communityName: 'Riverside',
  sportId: 'tennis',
  winner: { name: 'A', initials: 'A', tone: 'a1', avatarUrl: null },
  loser: { name: 'B', initials: 'B', tone: 'a2', avatarUrl: null },
  sets: [{ a: 6, b: 4 }],
};

describe('TelegramCardPosterService.enqueueIfEligible', () => {
  it('is a no-op when the Activity is not eligible for fan-out', async () => {
    const { service, queue } = makeService({ eligible: false });
    await service.enqueueIfEligible('EVT-1');
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('is a no-op (not an error) when the activity type has no card renderer', async () => {
    const { service, queue } = makeService({
      eligible: true,
      cardData: 'unsupported',
    });
    await service.enqueueIfEligible('EVT-1');
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('enqueues a job with a composed caption when eligible with a real card', async () => {
    const { service, queue } = makeService({
      eligible: true,
      cardData,
      community: { telegramGroupId: 'grp-1', telegramGroupLanguage: 'en' },
    });
    await service.enqueueIfEligible('EVT-1');
    expect(queue.add).toHaveBeenCalledTimes(1);
    const [name, job] = queue.add.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(name).toBe('telegram-card-post');
    expect(job).toMatchObject({
      activityId: 'EVT-1',
      groupId: 'grp-1',
      groupLanguage: 'en',
    });
    expect(job.captionText).toContain('A defeated B');
  });

  it('defaults groupLanguage to en when the community has none set', async () => {
    const { service, queue } = makeService({
      eligible: true,
      cardData,
      community: { telegramGroupId: 'grp-1', telegramGroupLanguage: null },
    });
    await service.enqueueIfEligible('EVT-1');
    const [, job] = queue.add.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(job.groupLanguage).toBe('en');
  });
});
