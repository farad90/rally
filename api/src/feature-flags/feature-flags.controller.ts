import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { FeatureFlagsService } from './feature-flags.service';

/**
 * Roadmap V2 C4 — `GET /feature-flags` returns the resolved on/off state
 * for every flag, scoped to the caller. Authenticated only: percentage
 * rollout needs a stable identity to hash against, and this app has no
 * precedent for a meaningfully "anonymous" feature flag today — a
 * genuinely guest-visible flag is a real, separate future need if it
 * ever comes up, not something worth half-building speculatively here.
 */
@UseGuards(JwtAuthGuard)
@Controller('feature-flags')
export class FeatureFlagsController {
  constructor(private readonly featureFlags: FeatureFlagsService) {}

  @Get()
  getMyFlags(@CurrentUser() user: RequestUser) {
    return this.featureFlags.getResolvedFlagsForUser(user.userId);
  }
}
