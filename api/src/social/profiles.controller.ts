import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { OptionalCurrentUser } from '../auth/optional-current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { ProfileVisibilityService } from './profile-visibility.service';
import { MeAggregatesService } from '../users/me-aggregates.service';

const DEFAULT_MATCHES_LIMIT = 20;
const MAX_MATCHES_LIMIT = 50;

@UseGuards(OptionalJwtAuthGuard)
@Controller('users')
export class ProfilesController {
  constructor(
    private readonly profileVisibility: ProfileVisibilityService,
    private readonly meAggregates: MeAggregatesService,
  ) {}

  @Get(':id/profile')
  getProfile(
    @Param('id') id: string,
    @OptionalCurrentUser() user?: RequestUser,
  ) {
    return this.profileVisibility.getVisibleProfile(user?.userId ?? null, id);
  }

  /**
   * Rally UX/Product PRD Phase 4 — interactive Match History. Gated the
   * same way `getVisibleProfile`'s 'none' tier omits bio/achievements: an
   * unfollowed private profile gets an empty page, never a thrown error
   * (a match-history list existing-but-empty leaks nothing new).
   */
  @Get(':id/matches')
  async getMatches(
    @Param('id') id: string,
    @Query('before') before?: string,
    @Query('limit') limit?: string,
    @OptionalCurrentUser() user?: RequestUser,
  ) {
    const tier = await this.profileVisibility.getTier(user?.userId ?? null, id);
    if (tier === 'none') return { items: [], nextBefore: null };
    const parsedLimit = Math.min(
      Math.max(parseInt(limit ?? '', 10) || DEFAULT_MATCHES_LIMIT, 1),
      MAX_MATCHES_LIMIT,
    );
    return this.meAggregates.listMatches(id, {
      before: before ? new Date(before) : undefined,
      limit: parsedLimit,
    });
  }

  /** Rally UX/Product PRD Phase 4 — Active Ladders + Active Competitions. */
  @Get(':id/active-competitions')
  async getActiveCompetitions(
    @Param('id') id: string,
    @OptionalCurrentUser() user?: RequestUser,
  ) {
    const tier = await this.profileVisibility.getTier(user?.userId ?? null, id);
    if (tier === 'none') return [];
    return this.meAggregates.getActiveCompetitions(id);
  }

  /** Rally UX/Product PRD Phase 4 — the Communities list/count on a profile. */
  @Get(':id/communities')
  async getCommunities(
    @Param('id') id: string,
    @OptionalCurrentUser() user?: RequestUser,
  ) {
    const tier = await this.profileVisibility.getTier(user?.userId ?? null, id);
    if (tier === 'none') return [];
    return this.meAggregates.listMyCommunities(id);
  }
}
