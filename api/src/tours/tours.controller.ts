import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ToursService } from './tours.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';

/**
 * Phase 3 — Settings & Feature Additions: Onboarding Tour + Help Menu.
 * Same pattern as AccountDeletionController/MediaController — every
 * endpoint is scoped to the caller's own user via JwtAuthGuard +
 * @CurrentUser, no userId route param anywhere.
 */
@UseGuards(JwtAuthGuard)
@Controller('tours')
export class ToursController {
  constructor(private readonly tours: ToursService) {}

  @Get('progress')
  listProgress(@CurrentUser() user: RequestUser) {
    return this.tours.listProgress(user.userId);
  }

  @Post(':tourKey/complete')
  complete(
    @CurrentUser() user: RequestUser,
    @Param('tourKey') tourKey: string,
  ) {
    return this.tours.upsertProgress(user.userId, tourKey, false);
  }

  @Post(':tourKey/skip')
  skip(@CurrentUser() user: RequestUser, @Param('tourKey') tourKey: string) {
    return this.tours.upsertProgress(user.userId, tourKey, true);
  }
}
