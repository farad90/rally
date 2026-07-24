import { Controller, Get, Param } from '@nestjs/common';
import { ActivityService } from './activity.service';

/**
 * Unauthenticated by design (matches VenuesController's precedent): the
 * card-render route (app/card-render/[activityId].tsx) is hit by a
 * headless browser with no Rally session, and the data returned here is
 * about to be posted publicly into the Activity's own Telegram group
 * anyway (Telegram doc §7 — community-scoped visibility, not per-post).
 */
@Controller('activities')
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get(':id/card')
  getCardData(@Param('id') id: string) {
    return this.activity.getCardData(id);
  }
}
