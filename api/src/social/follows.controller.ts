import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { OptionalCurrentUser } from '../auth/optional-current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { FollowsService } from './follows.service';
import { CreateFollowDto } from './dto/create-follow.dto';
import { FolloweeType } from '@prisma/client';
import { ProfileVisibilityService } from './profile-visibility.service';

@Controller('follows')
export class FollowsController {
  constructor(
    private readonly follows: FollowsService,
    private readonly profileVisibility: ProfileVisibilityService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  follow(@CurrentUser() user: RequestUser, @Body() dto: CreateFollowDto) {
    return this.follows.follow(user.userId, dto.followeeType, dto.followeeId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/accept')
  accept(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.follows.accept(id, user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/decline')
  decline(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.follows.decline(id, user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  unfollow(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.follows.unfollow(id, user.userId);
  }

  // The caller's own incoming requests — no userId param by design.
  @UseGuards(JwtAuthGuard)
  @Get('requests')
  listRequests(@CurrentUser() user: RequestUser) {
    return this.follows.listPendingRequests(user.userId);
  }

  // Rally UX/Product PRD Phase 4 — `userId` optionally names a DIFFERENT
  // target (the new Following screen viewing someone else's list); omitted,
  // this is unchanged from before (the caller's own following list, no
  // gate needed on your own data). A target other than the caller is
  // tier-gated the same way Match History/Active Competitions are —
  // 'none' tier gets an empty list, never a thrown error.
  @UseGuards(JwtAuthGuard)
  @Get('following')
  async listFollowing(
    @CurrentUser() user: RequestUser,
    @Query('userId') userId?: string,
  ) {
    const targetId = userId ?? user.userId;
    if (targetId !== user.userId) {
      const tier = await this.profileVisibility.getTier(user.userId, targetId);
      if (tier === 'none') return [];
    }
    return this.follows.listFollowing(targetId);
  }

  // Upgraded from unauthenticated to OptionalJwtAuthGuard (Rally UX/Product
  // PRD Phase 4) so an authenticated caller's tier can be checked without
  // breaking anonymous access — an anonymous caller (no session) still gets
  // exactly the same public-target-only behavior as before, just now also
  // gated for a PRIVATE target's followers list ('none' tier -> []),
  // closing the "same tier fold... the one consistent rule" gap this
  // endpoint had (it previously had zero gating at all, unlike every other
  // profile-adjacent read).
  @UseGuards(OptionalJwtAuthGuard)
  @Get('followers')
  async listFollowers(
    @Query('followeeType') followeeType: FolloweeType,
    @Query('followeeId') followeeId: string,
    @OptionalCurrentUser() user?: RequestUser,
  ) {
    if (followeeType === 'user') {
      const tier = await this.profileVisibility.getTier(
        user?.userId ?? null,
        followeeId,
      );
      if (tier === 'none') return [];
    }
    return this.follows.listFollowers(followeeType, followeeId);
  }
}
