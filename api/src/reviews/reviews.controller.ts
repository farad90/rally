import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';

@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @UseGuards(JwtAuthGuard)
  @Post('reviews')
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateReviewDto) {
    return this.reviews.create(user.userId, dto);
  }

  // Public — a profile's aggregate rating is part of the same public-facing
  // profile summary other unauthenticated-readable data already is (mirrors
  // ActivityService.getCardData's own unauthenticated-route precedent);
  // per-review detail/authorship is not exposed by this endpoint.
  @Get('users/:userId/reviews/aggregate')
  aggregate(@Param('userId') userId: string) {
    return this.reviews.getAggregate(userId);
  }
}
