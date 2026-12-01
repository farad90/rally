import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ProgressionService } from '../progression.service';
import { ActivityService } from '../../activity/activity.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { TelegramCardPosterService } from '../../notifications/telegram-card-poster';
import { DeadlinesService } from '../deadlines/deadlines.service';
import { ResultsService } from './results.service';

const ORGANIZER_ID = 'user-organizer';
const OTHER_USER_ID = 'user-other';
const FIXTURE_ID = 'fixture-1';

function makeFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: FIXTURE_ID,
    entryAId: 'entry-a',
    entryBId: 'entry-b',
    parentFixtureId: null,
    status: 'pending',
    result: null,
    entryA: { memberUserIds: ['user-a'] },
    entryB: { memberUserIds: ['user-b'] },
    stage: {
      id: 'stage-1',
      type: 'bracket',
      config: {
        walkoverPolicy: 'opponentAdvances',
        resultReportingWindowHours: 48,
      },
      competitionId: 'comp-1',
      competition: { createdByUserId: ORGANIZER_ID },
    },
    ...overrides,
  };
}

function makeService(fixtureOverrides: Record<string, unknown> = {}) {
  const fixture = makeFixture(fixtureOverrides);
  const prisma = {
    fixture: {
      findUnique: jest.fn().mockResolvedValue(fixture),
      update: jest.fn().mockResolvedValue(fixture),
    },
  } as unknown as PrismaService;

  const progression = {} as unknown as ProgressionService;
  // B9 (Roadmap V2) — scheduleFixture now also emits a fixtureScheduled
  // Activity + notifies both entries + enqueues the Telegram card.
  const activity = {
    create: jest.fn().mockResolvedValue({ id: 'EVT-1' }),
  } as unknown as ActivityService;
  const notifications = {
    notify: jest.fn().mockResolvedValue(undefined),
  } as unknown as NotificationsService;
  const cardPoster = {
    enqueueIfEligible: jest.fn().mockResolvedValue(undefined),
  } as unknown as TelegramCardPosterService;
  const deadlines = {
    scheduleResultReportingDeadline: jest.fn().mockResolvedValue(undefined),
  } as unknown as DeadlinesService;

  return {
    service: new ResultsService(
      prisma,
      progression,
      activity,
      notifications,
      cardPoster,
      deadlines,
    ),
    prisma,
    deadlines,
    activity,
    notifications,
    cardPoster,
    fixture,
  };
}

describe('ResultsService.scheduleFixture (v2.4 §1 organizer-scheduled fixtures)', () => {
  const scheduledAt = new Date('2026-08-01T10:00:00Z');

  it('rejects a ladder fixture — those are scheduled via chat, not this endpoint', async () => {
    const { service } = makeService({
      stage: {
        id: 'stage-1',
        type: 'ladder',
        config: { resultReportingWindowHours: 48 },
        competitionId: 'comp-1',
        competition: { createdByUserId: ORGANIZER_ID },
      },
    });

    await expect(
      service.scheduleFixture(FIXTURE_ID, ORGANIZER_ID, { scheduledAt }),
    ).rejects.toThrow(/scheduled by the two players via chat/);
  });

  it('rejects a non-organizer caller', async () => {
    const { service } = makeService();

    await expect(
      service.scheduleFixture(FIXTURE_ID, OTHER_USER_ID, { scheduledAt }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects a fixture with no opponent yet', async () => {
    const { service } = makeService({ entryBId: null });

    await expect(
      service.scheduleFixture(FIXTURE_ID, ORGANIZER_ID, { scheduledAt }),
    ).rejects.toThrow(/no opponent yet/);
  });

  it('rejects re-scheduling a fixture with an already-confirmed result', async () => {
    const { service } = makeService({
      result: { confirmedByUserId: 'someone' },
    });

    await expect(
      service.scheduleFixture(FIXTURE_ID, ORGANIZER_ID, { scheduledAt }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects scheduling an already-walkover/voided fixture', async () => {
    const { service } = makeService({ status: 'voided' });

    await expect(
      service.scheduleFixture(FIXTURE_ID, ORGANIZER_ID, { scheduledAt }),
    ).rejects.toThrow(/already voided/);
  });

  it('sets scheduledAt/status, schedules the resultReportingWindowHours deadline, and emits a fixtureScheduled Activity (B9)', async () => {
    const { service, prisma, deadlines, activity, notifications, cardPoster } =
      makeService();

    await service.scheduleFixture(FIXTURE_ID, ORGANIZER_ID, {
      scheduledAt,
      venueId: 'venue-1',
      court: 'Court 2',
    });

    expect(prisma.fixture.update).toHaveBeenCalledWith({
      where: { id: FIXTURE_ID },
      data: {
        scheduledAt,
        venueId: 'venue-1',
        court: 'Court 2',
        status: 'scheduled',
      },
    });
    expect(activity.create).toHaveBeenCalledWith({
      type: 'fixtureScheduled',
      payload: {
        fixtureId: FIXTURE_ID,
        entryAId: 'entry-a',
        entryBId: 'entry-b',
        scheduledAt: scheduledAt.toISOString(),
        venueId: 'venue-1',
        court: 'Court 2',
      },
      competitionId: 'comp-1',
    });
    expect(cardPoster.enqueueIfEligible).toHaveBeenCalledWith('EVT-1');
    expect(notifications.notify).toHaveBeenCalledWith(
      'user-a',
      'competitions',
      'notif_fixture_scheduled',
      { fixtureId: FIXTURE_ID, competitionId: 'comp-1' },
    );
    expect(notifications.notify).toHaveBeenCalledWith(
      'user-b',
      'competitions',
      'notif_fixture_scheduled',
      { fixtureId: FIXTURE_ID, competitionId: 'comp-1' },
    );
    expect(deadlines.scheduleResultReportingDeadline).toHaveBeenCalledWith(
      FIXTURE_ID,
      new Date(scheduledAt.getTime() + 48 * 3_600_000),
    );
  });
});

describe('ResultsService.organizerOverride — correcting a confirmed result', () => {
  const sets = [
    { a: 3, b: 6 },
    { a: 4, b: 6 },
  ]; // entry-b wins; the stored result says entry-a

  function setup(
    stage: { type?: string; config?: Record<string, unknown> } = {},
    next: Record<string, unknown> = {},
    downstreamFixtures = 0,
  ) {
    const base = makeFixture();
    const ctx = makeService({
      status: 'played',
      round: 1,
      stageId: 'stage-1',
      result: { winnerEntryId: 'entry-a', confirmedByUserId: ORGANIZER_ID },
      stage: {
        ...base.stage,
        type: stage.type ?? 'bracket',
        config: stage.config ?? {},
        competition: {
          createdByUserId: ORGANIZER_ID,
          scoringFormatConfig: {
            sport: 'tennis',
            preset: 'standardBestOf3',
            noAd: false,
          },
        },
      },
    });
    const prisma = ctx.prisma as unknown as Record<string, any>;
    prisma.fixture.count = jest.fn().mockResolvedValue(downstreamFixtures);
    prisma.fixture.findMany = jest.fn(
      ({ where }: { where: { round: number } }) =>
        Promise.resolve(
          where.round === 1
            ? [{ id: FIXTURE_ID }, { id: 'fixture-2' }]
            : [{ id: 'final', result: null, childFixtures: [], ...next }],
        ),
    );
    prisma.result = {
      update: jest.fn(),
      findUniqueOrThrow: jest.fn().mockResolvedValue({}),
    };
    prisma.activity = {
      findMany: jest.fn().mockResolvedValue([{ id: 'EVT-1' }]),
      update: jest.fn(),
    };
    prisma.$transaction = jest.fn((run: (tx: unknown) => unknown) =>
      run(prisma),
    );
    return { ...ctx, db: prisma };
  }

  const override = (service: ResultsService) =>
    service.organizerOverride(FIXTURE_ID, ORGANIZER_ID, sets);

  it('moves the new winner into the next, unplayed match and rewrites the card', async () => {
    const { service, db, activity } = setup();

    await override(service);

    expect(db.fixture.update).toHaveBeenCalledWith({
      where: { id: 'final' },
      data: { entryAId: 'entry-b' },
    });
    expect(db.activity.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'EVT-1' } }),
    );
    expect(activity.create).not.toHaveBeenCalled(); // not a new match
  });

  it.each([
    [
      'the next match was played',
      { type: 'bracket' },
      { result: { id: 'r' } },
      0,
      /already been played/,
    ],
    [
      'the next stage was drawn',
      { type: 'pool' },
      {},
      3,
      /next stage has already been drawn/,
    ],
    [
      'the bracket also routes losers',
      { type: 'bracket', config: { bracketSection: 'winners' } },
      {},
      0,
      /only the score/,
    ],
    [
      'ladder positions moved',
      { type: 'ladder', config: { variant: 'standard' } },
      {},
      0,
      /Ladder positions/,
    ],
  ])(
    'refuses a winner change when %s, writing nothing',
    async (_label, stage, next, downstream, message) => {
      const { service, db } = setup(stage, next, downstream);

      await expect(override(service)).rejects.toThrow(message);
      expect(db.result.update).not.toHaveBeenCalled();
      expect(db.fixture.update).not.toHaveBeenCalled();
    },
  );
});
