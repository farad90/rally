import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ChallengeStatus, RoleType } from '@prisma/client';
import { UsersService } from './users.service';
import { MeAggregatesService } from './me-aggregates.service';
import { OnboardingDto } from './dto/onboarding.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';

@UseGuards(JwtAuthGuard)
@Controller()
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly meAggregates: MeAggregatesService,
  ) {}

  @Get('me')
  getMe(@CurrentUser() user: RequestUser) {
    return this.users.getMe(user.userId);
  }

  @Patch('me')
  updateMe(@CurrentUser() user: RequestUser, @Body() dto: UpdateMeDto) {
    return this.users.updateMe(user.userId, dto);
  }

  @Patch('me/onboarding')
  completeOnboarding(
    @CurrentUser() user: RequestUser,
    @Body() dto: OnboardingDto,
  ) {
    return this.users.completeOnboarding(user.userId, dto);
  }

  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteMe(@CurrentUser() user: RequestUser) {
    return this.users.deleteMe(user.userId);
  }

  @Get('me/competitions')
  getMyCompetitions(@CurrentUser() user: RequestUser) {
    return this.meAggregates.getMyCompetitions(user.userId);
  }

  @Get('me/challenges')
  getMyChallenges(
    @CurrentUser() user: RequestUser,
    @Query('status') status?: ChallengeStatus,
  ) {
    return this.meAggregates.getMyChallenges(user.userId, status);
  }

  /** Communities where the caller is an active manager — gates the competition-creation entry point (Stage 8.7: org-scoped, club_manager-only). */
  @Get('me/communities-managed')
  getMyManagedCommunities(@CurrentUser() user: RequestUser) {
    return this.meAggregates.getMyManagedCommunities(user.userId);
  }

  /** Real career stats/achievements for the Me tab — replaces the previously-hardcoded STATS/ACHIEVEMENTS constants. */
  @Get('me/stats')
  getMyStats(@CurrentUser() user: RequestUser) {
    return this.meAggregates.getMyStats(user.userId);
  }

  @Get('users/search')
  searchUsers(
    @CurrentUser() user: RequestUser,
    @Query('q') q?: string,
    @Query('role') role?: RoleType,
    @Query('sport') sport?: string,
    @Query('city') city?: string,
    @Query('excludeSelf') excludeSelf?: string,
  ) {
    return this.users.search(
      q,
      role,
      sport,
      city,
      excludeSelf === 'true' ? user.userId : undefined,
    );
  }
}
