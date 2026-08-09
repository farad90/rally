import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { OptionalCurrentUser } from '../auth/optional-current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { CompetitionsService } from './competitions.service';

/**
 * Rally UX/Product PRD §8 — a dedicated Match page. `:activityId` is the
 * `matchResult` Activity's own id (not a raw Fixture id) — the one id
 * space that already covers both a Fixture-backed result and an ad-hoc
 * Friendly Match, matching what the feed's own MatchResultCard already
 * carries as `data.activityId`. See CompetitionsService.getMatchDetail
 * for the privacy gating (same optional-auth shape as
 * CompetitionsController.get — public content, personalized/gated when a
 * session exists).
 */
@Controller('matches')
export class MatchesController {
  constructor(private readonly competitions: CompetitionsService) {}

  @UseGuards(OptionalJwtAuthGuard)
  @Get(':activityId')
  get(
    @Param('activityId') activityId: string,
    @OptionalCurrentUser() user?: RequestUser,
  ) {
    return this.competitions.getMatchDetail(activityId, user?.userId ?? null);
  }
}
