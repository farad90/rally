import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SeedingService } from './seeding.service';
import { resolveFormatRulesConfig } from './format-rules/resolve';
import {
  defaultScoringFormat,
  ScoringFormatConfig,
} from './format-rules/scoring-format';
import { CreateCompetitionDto } from './dto/create-competition.dto';
import { SportId } from './format-rules/types';
import { ActivityService } from '../activity/activity.service';
import { TelegramCharterPosterService } from '../notifications/telegram-charter-poster';

@Injectable()
export class CompetitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seeding: SeedingService,
    private readonly activity: ActivityService,
    private readonly charterPoster: TelegramCharterPosterService,
  ) {}

  async create(userId: string, dto: CreateCompetitionDto) {
    const sport = await this.prisma.sportConfig.findUnique({
      where: { id: dto.sportId },
    });
    if (!sport) throw new NotFoundException(`Unknown sportId '${dto.sportId}'`);

    const formatRulesConfig = resolveFormatRulesConfig(
      dto.formatType,
      dto.formatRulesConfig ?? {},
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
