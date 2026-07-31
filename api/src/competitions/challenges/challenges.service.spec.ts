import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DeadlinesService } from '../deadlines/deadlines.service';
import { ActivityService } from '../../activity/activity.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { ConversationsService } from '../../chat/conversations.service';
import { MessagesService } from '../../chat/messages.service';
import { TelegramCardPosterService } from '../../notifications/telegram-card-poster';
import { ChallengesService } from './challenges.service';
import { defaultLadderRules } from '../format-rules/ladder-rules';

const STAGE_ID = 'stage-1';
const CHALLENGER_ID = 'entry-challenger';
const CHALLENGED_ID = 'entry-challenged';
const USER_ID = 'user-challenger';

function makeService(rulesOverrides: Record<string, unknown> = {}) {
  const rules = { ...defaultLadderRules(), ...rulesOverrides };

  const challengeCount = jest.fn().mockImplementation(({ where }) => {
    if (where.status === 'pending') return Promise.resolve(0);
    return Promise.resolve(0); // declineCountThisCycle default — overridden per-test
  });

  const prisma = {
    stage: {
      findUnique: jest.fn().mockResolvedValue({
        id: STAGE_ID,
        type: 'ladder',
        config: rules,
        competitionId: 'comp-1',
      }),
    },
    entry: {
      findUnique: jest.fn().mockResolvedValue({
        id: CHALLENGER_ID,
        memberUserIds: [USER_ID],
      }),
    },
    fixture: {
      findFirst: jest.fn().mockResolvedValue(null),
    },
    challenge: {
      count: challengeCount,
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
    },
    ladderLeave: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    standingEntry: {
      findMany: jest.fn().mockResolvedValue([]),
    },
  } as unknown as PrismaService;

  const deadlines = {} as unknown as DeadlinesService;
  const activity = {} as unknown as ActivityService;
  const notifications = {} as unknown as NotificationsService;
  const conversations = {} as unknown as ConversationsService;
  const messages = {} as unknown as MessagesService;
  const cardPoster = {} as unknown as TelegramCardPosterService;

  return {
    service: new ChallengesService(
      prisma,
      deadlines,
      activity,
      notifications,
      conversations,
      messages,
      cardPoster,
    ),
    prisma,
    challengeCount,
  };
}

describe('ChallengesService — declinePenalty enforcement (v2.3 §2.4)', () => {
  it('declinePenalty: none never blocks issuing, regardless of decline count', async () => {
    const { service, challengeCount } = makeService({
      declinePenalty: 'none',
    });
    challengeCount.mockImplementation(({ where }) =>
      Promise.resolve(where.status === 'pending' ? 0 : 99),
    );

    await expect(
      service.issueChallenge(STAGE_ID, USER_ID, CHALLENGER_ID, CHALLENGED_ID),
    ).rejects.toThrow(
      // gets past the decline-penalty guard and fails later on
      // eligibility (no standings seeded in this mock) — proves the
      // decline-penalty guard itself did not block it.
      /not currently challengeable/,
    );
  });

  it('declinePenalty: rankingBlock blocks issuing once the threshold is reached, with no time-based lift', async () => {
    const { service, prisma, challengeCount } = makeService({
      declinePenalty: 'rankingBlock',
      maxDeclinesBeforePenalty: 3,
    });
    challengeCount.mockImplementation(({ where }) =>
      Promise.resolve(where.status === 'pending' ? 0 : 3),
    );

    await expect(
      service.issueChallenge(STAGE_ID, USER_ID, CHALLENGER_ID, CHALLENGED_ID),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.issueChallenge(STAGE_ID, USER_ID, CHALLENGER_ID, CHALLENGED_ID),
    ).rejects.toThrow(/blocked from issuing new challenges/);
    expect(prisma.challenge.create).not.toHaveBeenCalled();
  });

  it('declinePenalty: cooldownPenalty blocks issuing while the loserCooldownHours window since the last violation is still open', async () => {
    const { service, prisma, challengeCount } = makeService({
      declinePenalty: 'cooldownPenalty',
      maxDeclinesBeforePenalty: 3,
      loserCooldownHours: 48,
    });
    challengeCount.mockImplementation(({ where }) =>
      Promise.resolve(where.status === 'pending' ? 0 : 3),
    );
    (prisma.challenge.findFirst as jest.Mock).mockResolvedValue({
      respondedAt: new Date(), // just now — well inside the 48h window
    });

    await expect(
      service.issueChallenge(STAGE_ID, USER_ID, CHALLENGER_ID, CHALLENGED_ID),
    ).rejects.toThrow(/decline-penalty cooldown/);
    expect(prisma.challenge.create).not.toHaveBeenCalled();
  });

  it('declinePenalty: cooldownPenalty stops blocking once the loserCooldownHours window has elapsed', async () => {
    const { service, prisma, challengeCount } = makeService({
      declinePenalty: 'cooldownPenalty',
      maxDeclinesBeforePenalty: 3,
      loserCooldownHours: 48,
    });
    challengeCount.mockImplementation(({ where }) =>
      Promise.resolve(where.status === 'pending' ? 0 : 3),
    );
    (prisma.challenge.findFirst as jest.Mock).mockResolvedValue({
      respondedAt: new Date(Date.now() - 72 * 3_600_000), // 72h ago — past the 48h window
    });

    await expect(
      service.issueChallenge(STAGE_ID, USER_ID, CHALLENGER_ID, CHALLENGED_ID),
    ).rejects.toThrow(
      // past the decline-penalty guard, fails later on eligibility instead
      /not currently challengeable/,
    );
  });

  it('below the maxDeclinesBeforePenalty threshold, no penalty applies even with a cooldownPenalty/rankingBlock policy configured', async () => {
    const { service, challengeCount } = makeService({
      declinePenalty: 'rankingBlock',
      maxDeclinesBeforePenalty: 3,
    });
    challengeCount.mockImplementation(({ where }) =>
      Promise.resolve(where.status === 'pending' ? 0 : 2),
    );

    await expect(
      service.issueChallenge(STAGE_ID, USER_ID, CHALLENGER_ID, CHALLENGED_ID),
    ).rejects.toThrow(/not currently challengeable/);
  });
});
