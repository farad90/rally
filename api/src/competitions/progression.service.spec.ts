import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SeedingService } from './seeding.service';
import { StandingsService } from './standings.service';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ProgressionService } from './progression.service';

const COMPETITION_ID = 'comp-1';
const ORGANIZER_ID = 'user-organizer';
const LADDER_STAGE_ID = 'stage-ladder';
const POOL_STAGE_ID = 'stage-pool';
const PLACEHOLDER_STAGE_ID = 'stage-placeholder';

function makeEntry(id: string) {
  return {
    id,
    type: 'singles',
    memberUserIds: [],
    name: `Entry ${id}`,
    rating: null,
  };
}

function makeService(
  overrides: {
    progressionRule?: unknown;
    placeholderStageType?: string;
  } = {},
) {
  const stageCreateCalls: unknown[] = [];
  const ruleCreateCalls: unknown[] = [];
  const ruleUpdateCalls: unknown[] = [];
  const entryCreateCalls: unknown[] = [];

  const placeholderRule = overrides.progressionRule ?? null;

  const prisma = {
    stage: {
      findUniqueOrThrow: jest.fn().mockImplementation(({ where }) => {
        if (where.id === LADDER_STAGE_ID) {
          return Promise.resolve({
            id: LADDER_STAGE_ID,
            competitionId: COMPETITION_ID,
            order: 1,
            type: 'ladder',
          });
        }
        if (where.id === POOL_STAGE_ID) {
          return Promise.resolve({
            id: POOL_STAGE_ID,
            competitionId: COMPETITION_ID,
            order: 1,
            type: 'pool',
          });
        }
        throw new Error(`unexpected stage id ${where.id as string}`);
      }),
      create: jest.fn().mockImplementation(({ data }) => {
        stageCreateCalls.push(data);
        return Promise.resolve({ id: 'stage-new-bracket', ...data });
      }),
    },
    competition: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        id: COMPETITION_ID,
        createdByUserId: ORGANIZER_ID,
      }),
    },
    standingEntry: {
      findMany: jest.fn().mockResolvedValue([
        { entryId: 'entry-1', rank: 1 },
        { entryId: 'entry-2', rank: 2 },
      ]),
    },
    fixture: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ entryAId: 'entry-1', entryBId: 'entry-2' }]),
      create: jest.fn().mockResolvedValue(undefined),
      count: jest.fn().mockResolvedValue(0),
    },
    entry: {
      findUniqueOrThrow: jest
        .fn()
        .mockImplementation(({ where }) =>
          Promise.resolve(makeEntry(where.id as string)),
        ),
      create: jest.fn().mockImplementation(({ data }) => {
        entryCreateCalls.push(data);
        return Promise.resolve({ id: `copy-${entryCreateCalls.length}` });
      }),
    },
    progressionRule: {
      findFirst: jest.fn().mockResolvedValue(
        placeholderRule
          ? {
              id: 'rule-placeholder',
              fromStageId: placeholderRule as string,
              toAction: 'customComposition',
              toStage: {
                id: PLACEHOLDER_STAGE_ID,
                type: overrides.placeholderStageType ?? 'bracket',
              },
            }
          : null,
      ),
      create: jest.fn().mockImplementation((args) => {
        ruleCreateCalls.push(args);
        return Promise.resolve(undefined);
      }),
      update: jest.fn().mockImplementation((args) => {
        ruleUpdateCalls.push(args);
        return Promise.resolve(undefined);
      }),
    },
    $transaction: jest.fn((run: (tx: unknown) => unknown) => run({})),
  } as unknown as PrismaService;

  const createShells = jest.fn().mockResolvedValue({});
  const seeding = {
    createSingleEliminationShells: createShells,
  } as unknown as SeedingService;
  const standings = {} as unknown as StandingsService;
  const activity = {} as unknown as ActivityService;
  const notifications = {} as unknown as NotificationsService;

  const service = new ProgressionService(
    prisma,
    seeding,
    standings,
    activity,
    notifications,
  );

  return {
    service,
    prisma,
    stageCreateCalls,
    ruleCreateCalls,
    ruleUpdateCalls,
    entryCreateCalls,
    createShells,
  };
}

describe('ProgressionService — Custom composition placeholder reuse (B5)', () => {
  describe('endLadderCycleWithTopNKnockout', () => {
    it('standalone ladder (no Custom placeholder): creates a brand-new bracket stage, unchanged regression behavior', async () => {
      const { service, stageCreateCalls, ruleCreateCalls, ruleUpdateCalls } =
        makeService();

      const bracketStageId = await service.endLadderCycleWithTopNKnockout(
        LADDER_STAGE_ID,
        2,
        ORGANIZER_ID,
      );

      expect(stageCreateCalls).toHaveLength(1);
      expect(ruleCreateCalls).toHaveLength(1);
      expect(ruleUpdateCalls).toHaveLength(0);
      expect(bracketStageId).toBe('stage-new-bracket');
    });

    it('a Custom composition placeholder pointing to a bracket stage: populates it in place instead of creating a parallel one', async () => {
      const {
        service,
        stageCreateCalls,
        ruleCreateCalls,
        ruleUpdateCalls,
        entryCreateCalls,
      } = makeService({ progressionRule: LADDER_STAGE_ID });

      const bracketStageId = await service.endLadderCycleWithTopNKnockout(
        LADDER_STAGE_ID,
        2,
        ORGANIZER_ID,
      );

      expect(bracketStageId).toBe(PLACEHOLDER_STAGE_ID);
      expect(stageCreateCalls).toHaveLength(0); // no parallel stage created
      expect(ruleCreateCalls).toHaveLength(0); // no second, duplicate rule
      expect(ruleUpdateCalls).toHaveLength(1);
      expect(ruleUpdateCalls[0]).toEqual({
        where: { id: 'rule-placeholder' },
        data: {
          fromCondition: { type: 'top-n-exit', n: 2 },
          toAction: 'topNKnockout',
        },
      });
      expect(entryCreateCalls).toHaveLength(2); // both top-N entries seeded into the placeholder
      for (const call of entryCreateCalls) {
        expect((call as { stageId: string }).stageId).toBe(
          PLACEHOLDER_STAGE_ID,
        );
      }
    });

    it('a Custom composition placeholder pointing to a NON-bracket stage: rejects clearly rather than mis-seeding it', async () => {
      const { service, stageCreateCalls } = makeService({
        progressionRule: LADDER_STAGE_ID,
        placeholderStageType: 'pool',
      });

      await expect(
        service.endLadderCycleWithTopNKnockout(
          LADDER_STAGE_ID,
          2,
          ORGANIZER_ID,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(stageCreateCalls).toHaveLength(0);
    });
  });

  describe('advancePoolToKnockout', () => {
    it('a Custom composition placeholder pointing to a bracket stage: populates it in place instead of creating a parallel one', async () => {
      const { service, stageCreateCalls, ruleCreateCalls, ruleUpdateCalls } =
        makeService({ progressionRule: POOL_STAGE_ID });

      const bracketStageId = await service.advancePoolToKnockout(
        POOL_STAGE_ID,
        1,
        ORGANIZER_ID,
      );

      expect(bracketStageId).toBe(PLACEHOLDER_STAGE_ID);
      expect(stageCreateCalls).toHaveLength(0);
      expect(ruleCreateCalls).toHaveLength(0);
      expect(ruleUpdateCalls).toHaveLength(1);
    });

    it('standalone pool (no Custom placeholder): creates a brand-new bracket stage, unchanged regression behavior', async () => {
      const { service, stageCreateCalls, ruleCreateCalls, createShells } =
        makeService();

      const bracketStageId = await service.advancePoolToKnockout(
        POOL_STAGE_ID,
        1,
        ORGANIZER_ID,
      );

      expect(stageCreateCalls).toHaveLength(1);
      expect(ruleCreateCalls).toHaveLength(1);
      expect(bracketStageId).toBe('stage-new-bracket');
      // the shared builder (which resolves byes) draws the knockout
      expect(createShells).toHaveBeenCalledWith(
        expect.anything(),
        'stage-new-bracket',
        ['copy-1'],
        1,
        'topSeedsFirst',
      );
    });
  });
});
