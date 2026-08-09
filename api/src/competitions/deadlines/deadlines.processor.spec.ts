import { PrismaService } from '../../prisma/prisma.service';
import { ChallengesService } from '../challenges/challenges.service';
import { StandingsService } from '../standings.service';
import { ProgressionService } from '../progression.service';
import { ActivityService } from '../../activity/activity.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { TelegramCardPosterService } from '../../notifications/telegram-card-poster';
import { DeadlinesProcessor } from './deadlines.processor';

const FIXTURE_ID = 'fixture-1';
const ORGANIZER_ID = 'user-organizer';

function makeLadderFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: FIXTURE_ID,
    stageId: 'stage-1',
    entryAId: 'entry-challenger',
    entryBId: 'entry-challenged',
    parentFixtureId: null,
    status: 'pending',
    result: null,
    challenge: { challengerEntryId: 'entry-challenger' },
    stage: {
      id: 'stage-1',
      type: 'ladder',
      config: { noShowPolicy: 'organizerReview' },
      competitionId: 'comp-1',
      competition: { createdByUserId: ORGANIZER_ID },
    },
    ...overrides,
  };
}

function makeBracketFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: FIXTURE_ID,
    stageId: 'stage-1',
    entryAId: 'entry-a',
    entryBId: 'entry-b',
    parentFixtureId: null,
    status: 'scheduled',
    result: null,
    challenge: null,
    stage: {
      id: 'stage-1',
      type: 'bracket',
      config: { walkoverPolicy: 'opponentAdvances' },
      competitionId: 'comp-1',
      competition: { createdByUserId: ORGANIZER_ID },
    },
    ...overrides,
  };
}

function makeProcessor(fixture: Record<string, unknown>) {
  const prisma = {
    fixture: {
      findUnique: jest.fn().mockResolvedValue(fixture),
      update: jest.fn().mockResolvedValue(fixture),
    },
    result: {
      create: jest.fn().mockResolvedValue(undefined),
      update: jest.fn().mockResolvedValue(undefined),
    },
    entry: {
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ memberUserIds: ['user-loser'] }),
    },
  } as unknown as PrismaService;

  const challenges = {} as unknown as ChallengesService;
  const standings = {
    applyLadderMatchResult: jest.fn().mockResolvedValue(undefined),
  } as unknown as StandingsService;
  const progression = {
    applyStageProgression: jest.fn().mockResolvedValue(undefined),
    maybeResolveTeamTie: jest.fn().mockResolvedValue(undefined),
  } as unknown as ProgressionService;
  const activity = {
    create: jest.fn().mockResolvedValue({ id: 'EVT-1' }),
  } as unknown as ActivityService;
  const notifications = {
    notify: jest.fn().mockResolvedValue(undefined),
  } as unknown as NotificationsService;
  const cardPoster = {
    enqueueIfEligible: jest.fn().mockResolvedValue(undefined),
  } as unknown as TelegramCardPosterService;

  const processor = new DeadlinesProcessor(
    prisma,
    challenges,
    standings,
    progression,
    activity,
    notifications,
    cardPoster,
  );

  return {
    processor,
    prisma,
    standings,
    progression,
    activity,
    notifications,
    cardPoster,
  };
}

async function fireDeadline(processor: DeadlinesProcessor) {
  await processor.process({
    name: 'result-reporting-deadline',
    data: { fixtureId: FIXTURE_ID },
  } as never);
}

describe('DeadlinesProcessor — ladder noShowPolicy (regression guard, unchanged behavior)', () => {
  it('organizerReview: logs only, no DB mutation', async () => {
    const { processor, prisma, standings } = makeProcessor(
      makeLadderFixture({
        stage: {
          ...makeLadderFixture().stage,
          config: { noShowPolicy: 'organizerReview' },
        },
      }),
    );
    await fireDeadline(processor);
    expect(prisma.fixture.update).not.toHaveBeenCalled();
    expect(standings.applyLadderMatchResult).not.toHaveBeenCalled();
  });

  it('voidChallenge: voids the fixture', async () => {
    const { processor, prisma } = makeProcessor(
      makeLadderFixture({
        stage: {
          ...makeLadderFixture().stage,
          config: { noShowPolicy: 'voidChallenge' },
        },
      }),
    );
    await fireDeadline(processor);
    expect(prisma.fixture.update).toHaveBeenCalledWith({
      where: { id: FIXTURE_ID },
      data: { status: 'voided' },
    });
  });

  it('forfeitToChallenger: awards the challenger a walkover win via StandingsService', async () => {
    const { processor, prisma, standings } = makeProcessor(
      makeLadderFixture({
        stage: {
          ...makeLadderFixture().stage,
          config: { noShowPolicy: 'forfeitToChallenger' },
        },
      }),
    );
    await fireDeadline(processor);
    expect(prisma.result.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ winnerEntryId: 'entry-challenger' }),
      }),
    );
    expect(standings.applyLadderMatchResult).toHaveBeenCalledWith(
      'stage-1',
      'entry-challenger',
      'entry-challenged',
      expect.anything(),
    );
  });

  it('already resolved (a result exists): no-op regardless of policy', async () => {
    const { processor, prisma } = makeProcessor(
      makeLadderFixture({ result: { winnerEntryId: 'entry-challenger' } }),
    );
    await fireDeadline(processor);
    expect(prisma.fixture.update).not.toHaveBeenCalled();
    expect(prisma.result.create).not.toHaveBeenCalled();
  });
});

describe('DeadlinesProcessor — walkoverPolicy for organizer-scheduled formats (B2, new)', () => {
  it('nobody reported anything: both policy values fall back to a notify-only no-op (no fault signal)', async () => {
    const { processor, prisma, notifications, progression } = makeProcessor(
      makeBracketFixture({
        stage: {
          ...makeBracketFixture().stage,
          config: { walkoverPolicy: 'opponentAdvances' },
        },
      }),
    );
    await fireDeadline(processor);
    expect(prisma.result.update).not.toHaveBeenCalled();
    expect(progression.applyStageProgression).not.toHaveBeenCalled();
    expect(notifications.notify).toHaveBeenCalledWith(
      ORGANIZER_ID,
      'competitions',
      'notif_fixture_needs_review',
      { fixtureId: FIXTURE_ID, competitionId: 'comp-1' },
    );
  });

  it('one side reported, unconfirmed, organizerReview: notify only, leaves the pending report untouched', async () => {
    const { processor, prisma, notifications } = makeProcessor(
      makeBracketFixture({
        status: 'played',
        result: {
          winnerEntryId: 'entry-a',
          confirmedByUserId: null,
          disputedAt: null,
          scoreJson: {},
        },
        stage: {
          ...makeBracketFixture().stage,
          config: { walkoverPolicy: 'organizerReview' },
        },
      }),
    );
    await fireDeadline(processor);
    expect(prisma.result.update).not.toHaveBeenCalled();
    expect(notifications.notify).toHaveBeenCalledWith(
      ORGANIZER_ID,
      'competitions',
      'notif_fixture_needs_review',
      { fixtureId: FIXTURE_ID, competitionId: 'comp-1' },
    );
  });

  it('one side reported, unconfirmed, opponentAdvances: auto-confirms in favor of the reporter and dispatches progression', async () => {
    const { processor, prisma, progression, activity, notifications } =
      makeProcessor(
        makeBracketFixture({
          status: 'played',
          result: {
            winnerEntryId: 'entry-a',
            confirmedByUserId: null,
            disputedAt: null,
            scoreJson: { sets: [] },
          },
          stage: {
            ...makeBracketFixture().stage,
            config: { walkoverPolicy: 'opponentAdvances' },
          },
        }),
      );
    await fireDeadline(processor);
    expect(prisma.result.update).toHaveBeenCalledWith({
      where: { fixtureId: FIXTURE_ID },
      data: { confirmedByUserId: ORGANIZER_ID, disputedAt: null },
    });
    expect(progression.applyStageProgression).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'stage-1' }),
      FIXTURE_ID,
      'entry-a',
      'entry-b',
    );
    expect(activity.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'matchResult' }),
    );
    expect(notifications.notify).toHaveBeenCalledWith(
      'user-loser',
      'competitions',
      'notif_match_result_confirmed',
      {
        fixtureId: FIXTURE_ID,
        winnerEntryId: 'entry-a',
        competitionId: 'comp-1',
      },
    );
  });

  it('a Team rubber (parentFixtureId set): dispatches to maybeResolveTeamTie, not applyStageProgression', async () => {
    const { processor, progression } = makeProcessor(
      makeBracketFixture({
        status: 'played',
        parentFixtureId: 'tie-fixture-1',
        result: {
          winnerEntryId: 'entry-a',
          confirmedByUserId: null,
          disputedAt: null,
          scoreJson: {},
        },
        stage: {
          ...makeBracketFixture().stage,
          config: { walkoverPolicy: 'opponentAdvances' },
        },
      }),
    );
    await fireDeadline(processor);
    expect(progression.maybeResolveTeamTie).toHaveBeenCalledWith(
      'tie-fixture-1',
    );
    expect(progression.applyStageProgression).not.toHaveBeenCalled();
  });

  it('an active dispute is never auto-resolved, regardless of policy', async () => {
    const { processor, prisma, progression } = makeProcessor(
      makeBracketFixture({
        status: 'played',
        result: {
          winnerEntryId: 'entry-a',
          confirmedByUserId: null,
          disputedAt: new Date(),
          scoreJson: {},
        },
        stage: {
          ...makeBracketFixture().stage,
          config: { walkoverPolicy: 'opponentAdvances' },
        },
      }),
    );
    await fireDeadline(processor);
    expect(prisma.result.update).not.toHaveBeenCalled();
    expect(progression.applyStageProgression).not.toHaveBeenCalled();
  });

  it('already confirmed: no-op', async () => {
    const { processor, prisma } = makeProcessor(
      makeBracketFixture({
        status: 'played',
        result: {
          winnerEntryId: 'entry-a',
          confirmedByUserId: 'someone',
          disputedAt: null,
          scoreJson: {},
        },
      }),
    );
    await fireDeadline(processor);
    expect(prisma.result.update).not.toHaveBeenCalled();
  });

  it('already walkover/voided: no-op', async () => {
    const { processor, prisma } = makeProcessor(
      makeBracketFixture({ status: 'voided' }),
    );
    await fireDeadline(processor);
    expect(prisma.result.update).not.toHaveBeenCalled();
  });
});
