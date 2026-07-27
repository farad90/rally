import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { FormatRulesConfig } from '../format-rules/resolve';
import { ScoringFormatConfig } from '../format-rules/scoring-format';
import { SportId } from '../format-rules/types';

/**
 * v2.3 §3 — the charter document's one canonical data source. Deliberately
 * a flat DTO of already-resolved config, not raw JSON passthrough: mirrors
 * activity.service.ts's ActivityCardData precedent — the caller (the
 * charter-render screen, reused for both the in-app Info tab and the
 * bot's headless PDF capture) turns this into prose entirely through its
 * own i18n (`t()`), same "canonical data, renderer does the composing"
 * split as cards. `formatRulesConfig` is exactly what
 * resolveFormatRulesConfig() stored at competition-creation time — never
 * re-resolved here, so a charter always reflects what the competition
 * actually shipped with, not today's defaults.
 */
export interface CharterData {
  competitionId: string;
  competitionName: string; // UGC — never localized
  communityName: string | null; // UGC — never localized
  sportId: SportId;
  formatType: 'ladder' | 'bracket' | 'pool';
  createdAt: string;
  scoringFormatConfig: ScoringFormatConfig;
  formatRulesConfig: FormatRulesConfig;
}

@Injectable()
export class CharterService {
  constructor(private readonly prisma: PrismaService) {}

  async getCharterData(competitionId: string): Promise<CharterData> {
    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      include: { community: true },
    });
    if (!competition) throw new NotFoundException('Competition not found');

    // resolveFormatRulesConfig() (competitions.service.ts's create()) only
    // ever accepts ladder/bracket/pool — swiss/team are a documented
    // fast-follow (resolve.ts) with no formatRulesConfig shape yet, so no
    // Competition row can exist with any other formatType today.
    if (
      competition.formatType !== 'ladder' &&
      competition.formatType !== 'bracket' &&
      competition.formatType !== 'pool'
    ) {
      throw new NotFoundException(
        `Charter rendering isn't supported for formatType "${competition.formatType}" yet`,
      );
    }

    return {
      competitionId: competition.id,
      competitionName: competition.name,
      communityName: competition.community?.name ?? null,
      sportId: competition.sportId as SportId,
      formatType: competition.formatType,
      createdAt: competition.createdAt.toISOString(),
      scoringFormatConfig:
        competition.scoringFormatConfig as unknown as ScoringFormatConfig,
      formatRulesConfig:
        competition.formatRulesConfig as unknown as FormatRulesConfig,
    };
  }
}
