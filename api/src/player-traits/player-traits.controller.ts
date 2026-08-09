import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { PlayerTraitsService } from './player-traits.service';
import { CreatePlayerTraitSubmissionDto } from './dto/create-player-trait-submission.dto';

@Controller()
export class PlayerTraitsController {
  constructor(private readonly playerTraits: PlayerTraitsService) {}

  @UseGuards(JwtAuthGuard)
  @Post('player-traits')
  create(
    @CurrentUser() user: RequestUser,
    @Body() dto: CreatePlayerTraitSubmissionDto,
  ) {
    return this.playerTraits.create(user.userId, dto);
  }

  // Public — mirrors ReviewsController's own `users/:userId/reviews/aggregate`
  // precedent (a profile's aggregate reputation data is part of the same
  // public-facing summary other unauthenticated-readable data already is;
  // per-submission detail/raterId is never exposed by this endpoint).
  @Get('users/:userId/player-traits/aggregate')
  aggregate(@Param('userId') userId: string) {
    return this.playerTraits.getAggregate(userId);
  }
}
