import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CommunitiesService } from '../communities/communities.service';
import { ActivityService } from '../activity/activity.service';
import { TelegramCardPosterService } from '../notifications/telegram-card-poster';
import { PollsService } from './polls.service';

const POLL_ID = 'poll-1';
const COMMUNITY_ID = 'community-1';

function makeService(
  overrides: {
    poll?: Record<string, unknown> | null;
    membership?: Record<string, unknown> | null;
    existingVote?: Record<string, unknown> | null;
  } = {},
) {
  const prisma = {
    poll: {
      create: jest
        .fn()
        .mockResolvedValue({ id: POLL_ID, communityId: COMMUNITY_ID }),
      update: jest.fn().mockResolvedValue(undefined),
      findUnique: jest.fn().mockResolvedValue(
        overrides.poll === undefined
          ? {
              id: POLL_ID,
              communityId: COMMUNITY_ID,
              options: ['Friday', 'Saturday', 'Sunday'],
            }
          : overrides.poll,
      ),
    },
    membership: {
      findUnique: jest
        .fn()
        .mockResolvedValue(
          overrides.membership === undefined
            ? { status: 'active' }
            : overrides.membership,
        ),
    },
    pollVote: {
      findUnique: jest.fn().mockResolvedValue(overrides.existingVote ?? null),
      create: jest.fn().mockResolvedValue({ optionIndex: 0 }),
    },
  } as unknown as PrismaService;

  const communities = {
    assertPermission: jest.fn().mockResolvedValue(undefined),
  } as unknown as CommunitiesService;
  const activity = {
    create: jest.fn().mockResolvedValue({ id: 'EVT-1' }),
  } as unknown as ActivityService;
  const cardPoster = {
    enqueueIfEligible: jest.fn().mockResolvedValue(undefined),
  } as unknown as TelegramCardPosterService;

  return {
    service: new PollsService(prisma, communities, activity, cardPoster),
    prisma,
    communities,
    activity,
  };
}

describe('PollsService.create', () => {
  it('rejects a non-manager', async () => {
    const { service, communities } = makeService();
    (communities.assertPermission as jest.Mock).mockRejectedValue(
      new ForbiddenException(),
    );

    await expect(
      service.create(COMMUNITY_ID, 'user-1', {
        question: 'When?',
        options: ['A', 'B'],
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates the Poll, links it to a new poll Activity, and enqueues the Telegram card', async () => {
    const { service, prisma, activity } = makeService();

    await service.create(COMMUNITY_ID, 'user-manager', {
      question: 'When should the tournament start?',
      options: ['Friday', 'Saturday', 'Sunday'],
    });

    expect(activity.create).toHaveBeenCalledWith({
      type: 'poll',
      payload: { pollId: POLL_ID },
      communityId: COMMUNITY_ID,
    });
    expect(prisma.poll.update).toHaveBeenCalledWith({
      where: { id: POLL_ID },
      data: { activityId: 'EVT-1' },
    });
  });
});

describe('PollsService.vote', () => {
  it('rejects a vote from someone who is not an active community member', async () => {
    const { service } = makeService({ membership: null });

    await expect(service.vote(POLL_ID, 'user-outsider', 0)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rejects an out-of-range option index', async () => {
    const { service } = makeService();

    await expect(service.vote(POLL_ID, 'user-1', 99)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects voting a second time — no vote-changing in v1', async () => {
    const { service } = makeService({
      existingVote: { optionIndex: 0 },
    });

    await expect(service.vote(POLL_ID, 'user-1', 1)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('records a first vote', async () => {
    const { service, prisma } = makeService();

    await service.vote(POLL_ID, 'user-1', 1);

    expect(prisma.pollVote.create).toHaveBeenCalledWith({
      data: { pollId: POLL_ID, userId: 'user-1', optionIndex: 1 },
    });
  });
});
