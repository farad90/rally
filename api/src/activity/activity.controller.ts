import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ActivityService } from './activity.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';

const DEFAULT_FEED_LIMIT = 20;
const MAX_FEED_LIMIT = 50;

@Controller('activities')
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  /**
   * Stage 8.6 item 3 — the Home feed's real data source (CLAUDE.md: "ONE
   * Activity record is the source of truth for mobile feed cards").
   * Authenticated, unlike getCardData below — this returns whatever the
   * requester is privately entitled to see, not a render about to be
   * posted publicly anyway.
   */
  @UseGuards(JwtAuthGuard)
  @Get()
  listFeed(
    @CurrentUser() user: RequestUser,
    @Query('before') before?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = Math.min(
      Math.max(parseInt(limit ?? '', 10) || DEFAULT_FEED_LIMIT, 1),
      MAX_FEED_LIMIT,
    );
    const parsedBefore = before ? new Date(before) : undefined;
    return this.activity.listMyFeed(user.userId, {
      before: parsedBefore,
      limit: parsedLimit,
    });
  }

  /**
   * Unauthenticated by design (matches VenuesController's precedent): the
   * card-render route (app/card-render/[activityId].tsx) is hit by a
   * headless browser with no Rally session, and the data returned here is
   * about to be posted publicly into the Activity's own Telegram group
   * anyway (Telegram doc §7 — community-scoped visibility, not per-post).
   */
  @Get(':id/card')
  getCardData(@Param('id') id: string) {
    return this.activity.getCardData(id);
  }
}
