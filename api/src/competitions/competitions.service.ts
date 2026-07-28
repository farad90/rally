import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FormatType, Prisma, StageType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SeedingService } from './seeding.service';
import { resolveFormatRulesConfig } from './format-rules/resolve';
import { TeamEntryShapeDefault } from './format-rules/team-rules';
import {
  defaultScoringFormat,
  ScoringFormatConfig,
} from './format-rules/scoring-format';
import { CreateCompetitionDto } from './dto/create-competition.dto';
import { SportId } from './format-rules/types';
import { ActivityService } from '../activity/activity.service';
import { TelegramCharterPosterService } from '../notifications/telegram-charter-poster';
import { BoxRolloverService } from './box-rollover/box-rollover.service';
import { BoxLeagueRules } from './format-rules/box-league-rules';

@Injectable()
export class CompetitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seeding: SeedingService,
    private readonly activity: ActivityService,
    private readonly charterPoster: TelegramCharterPosterService,
    private readonly boxRollover: BoxRolloverService,
  ) {}

  async create(userId: string, dto: CreateCompetitionDto) {
    const sport = await this.prisma.sportConfig.findUnique({
      where: { id: dto.sportId },
    });
    if (!sport) throw new NotFoundException(`Unknown sportId '${dto.sportId}'`);

    if (dto.formatType === 'custom') {
      return this.createCustom(userId, dto, sport.id as SportId);
    }

    const teamShape =
      dto.formatType === 'team'
        ? ((sport.entryShapes as Record<string, unknown>)?.team as
            | TeamEntryShapeDefault
            | undefined)
        : undefined;
    const formatRulesConfig = resolveFormatRulesConfig(
      dto.formatType,
      dto.formatRulesConfig ?? {},
      teamShape,
    );
    const scoringFormatConfig: ScoringFormatConfig = {
      ...defaultScoringFormat(dto.sportId as SportId),
      ...(dto.scoringFormatConfig as Partial<ScoringFormatConfig> | undefined),
    } as ScoringFormatConfig;

    const competition = await this.prisma.competition.create({
      data: {
        communityId: dto.communityId,
        sportId: dto.sportId,
        name: dto.name,
        formatType: dto.formatType,
        createdByUserId: userId,
        formatRulesConfig:
          formatRulesConfig as unknown as Prisma.InputJsonValue,
        scoringFormatConfig:
          scoringFormatConfig as unknown as Prisma.InputJsonValue,
        divisionConfig: (dto.divisionConfig ?? {}) as Prisma.InputJsonValue,
        registrationConfig: (dto.registrationConfig ??
          {}) as Prisma.InputJsonValue,
        schedulingConfig: (dto.schedulingConfig ?? {}) as Prisma.InputJsonValue,
        rankingConfig: (dto.rankingConfig ?? {}) as Prisma.InputJsonValue,
        venuesConfig: (dto.venuesConfig ?? {}) as Prisma.InputJsonValue,
        officialsConfig: (dto.officialsConfig ?? {}) as Prisma.InputJsonValue,
        statisticsConfig: (dto.statisticsConfig ?? {}) as Prisma.InputJsonValue,
      },
    });

    let stageId: string;
    if (dto.formatType === 'ladder') {
      stageId = await this.seeding.seedLadder(
        competition.id,
        dto.entries,
        formatRulesConfig as never,
      );
    } else if (dto.formatType === 'bracket') {
      stageId = await this.seeding.seedBracket(
        competition.id,
        dto.entries,
        formatRulesConfig as never,
      );
    } else if (dto.formatType === 'league') {
      stageId = await this.seeding.seedLeague(
        competition.id,
        dto.entries,
        formatRulesConfig as never,
      );
    } else if (dto.formatType === 'box') {
      const stageIds = await this.seeding.seedBoxLeague(
        competition.id,
        dto.entries,
        formatRulesConfig as never,
      );
      stageId = stageIds[0];
      const boxRules = formatRulesConfig as unknown as BoxLeagueRules;
      await this.boxRollover.scheduleCycleEnd(
        competition.id,
        1,
        new Date(Date.now() + boxRules.cycleLengthDays * 86_400_000),
      );
    } else if (dto.formatType === 'team') {
      stageId = await this.seeding.seedTeam(
        competition.id,
        dto.entries,
        formatRulesConfig as never,
      );
    } else {
      stageId = await this.seeding.seedPool(
        competition.id,
        dto.entries,
        formatRulesConfig as never,
      );
    }

    // v2.3 §3 — the charter is published the moment an organizer finalizes
    // a competition's configuration, which is exactly this create() call
    // (there's no separate "publish" step in the engine). payload is empty:
    // unlike matchResult/challenge cards, the charter has no per-event
    // facts to snapshot — charter.service.ts resolves it live from the
    // Competition row itself every time it's rendered.
    const charterActivity = await this.activity.create({
      type: 'charterPublished',
      payload: {},
      competitionId: competition.id,
    });
    await this.charterPoster.enqueueIfEligible(charterActivity.id, competition.id);

    return this.getById(competition.id, stageId);
  }

  /**
   * `formatType: 'custom'` (v2.4 §7) — the organizer composes the stage
   * graph directly. Only `stages[0]` is seeded with real entries/fixtures
   * here; later stages are placeholders + a `ProgressionRule` linking them,
   * populated once the prior stage's condition is met (an organizer-
   * triggered advance step — a fast-follow beyond creation, same pattern
   * Group+Knockout already uses for its knockout phase). `swiss` stage
   * type resolves through the `pool` config family (`variant: 'swiss'`) —
   * there's no separate top-level Swiss ruleset, per resolve.ts.
   */
  private async createCustom(
    userId: string,
    dto: CreateCompetitionDto,
    sportId: SportId,
  ) {
    if (!dto.stages || dto.stages.length === 0) {
      throw new BadRequestException(
        'formatType "custom" requires at least one stage in `stages`',
      );
    }

    const scoringFormatConfig: ScoringFormatConfig = {
      ...defaultScoringFormat(sportId),
      ...(dto.scoringFormatConfig as Partial<ScoringFormatConfig> | undefined),
    } as ScoringFormatConfig;

    const competition = await this.prisma.competition.create({
      data: {
        communityId: dto.communityId,
        sportId: dto.sportId,
        name: dto.name,
        formatType: 'custom' as FormatType,
        createdByUserId: userId,
        formatRulesConfig: {} as Prisma.InputJsonValue,
        scoringFormatConfig:
          scoringFormatConfig as unknown as Prisma.InputJsonValue,
        divisionConfig: (dto.divisionConfig ?? {}) as Prisma.InputJsonValue,
        registrationConfig: (dto.registrationConfig ??
          {}) as Prisma.InputJsonValue,
        schedulingConfig: (dto.schedulingConfig ?? {}) as Prisma.InputJsonValue,
        rankingConfig: (dto.rankingConfig ?? {}) as Prisma.InputJsonValue,
        venuesConfig: (dto.venuesConfig ?? {}) as Prisma.InputJsonValue,
        officialsConfig: (dto.officialsConfig ?? {}) as Prisma.InputJsonValue,
        statisticsConfig: (dto.statisticsConfig ?? {}) as Prisma.InputJsonValue,
      },
    });

    const resolveStageConfig = (
      type: StageType,
      config: Record<string, unknown> = {},
    ) => {
      if (type === 'ladder') return resolveFormatRulesConfig('ladder', config);
      if (type === 'bracket')
        return resolveFormatRulesConfig('bracket', config);
      // 'pool' and 'swiss' both resolve through the pool family.
      return resolveFormatRulesConfig('pool', {
        ...config,
        variant: type === 'swiss' ? 'swiss' : (config.variant ?? 'roundRobin'),
      });
    };

    const first = dto.stages[0];
    const firstConfig = resolveStageConfig(first.type, first.config);
    let firstStageId: string;
    if (first.type === 'ladder') {
      firstStageId = await this.seeding.seedLadder(
        competition.id,
        dto.entries,
        firstConfig as never,
      );
    } else if (first.type === 'bracket') {
      firstStageId = await this.seeding.seedBracket(
        competition.id,
        dto.entries,
        firstConfig as never,
      );
    } else {
      firstStageId = await this.seeding.seedPool(
        competition.id,
        dto.entries,
        firstConfig as never,
      );
    }

    let previousStageId = firstStageId;
    for (let i = 1; i < dto.stages.length; i++) {
      const spec = dto.stages[i];
      const config = resolveStageConfig(spec.type, spec.config);
      const stage = await this.prisma.stage.create({
        data: {
          competitionId: competition.id,
          type: spec.type,
          order: i,
          config: config as unknown as Prisma.InputJsonValue,
        },
      });
      await this.prisma.progressionRule.create({
        data: {
          fromStageId: previousStageId,
          fromCondition: (spec.fromCondition ?? {
            type: 'winner-advances',
          }) as Prisma.InputJsonValue,
          toStageId: stage.id,
          toAction: 'customComposition',
        },
      });
      previousStageId = stage.id;
    }

    const charterActivity = await this.activity.create({
      type: 'charterPublished',
      payload: {},
      competitionId: competition.id,
    });
    await this.charterPoster.enqueueIfEligible(
      charterActivity.id,
      competition.id,
    );

    return this.getById(competition.id, firstStageId);
  }

  async getById(id: string, highlightStageId?: string) {
    const competition = await this.prisma.competition.findUnique({
      where: { id },
      include: {
        stages: {
          include: {
            entries: true,
            fixtures: { include: { result: true } },
            standingEntries: { orderBy: { rank: 'asc' } },
          },
          orderBy: { order: 'asc' },
        },
      },
    });
    if (!competition) throw new NotFoundException('Competition not found');
    return { ...competition, initialStageId: highlightStageId };
  }
}
