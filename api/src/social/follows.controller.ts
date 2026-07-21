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
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { FollowsService } from './follows.service';
import { CreateFollowDto } from './dto/create-follow.dto';
import { FolloweeType } from '@prisma/client';

@Controller('follows')
export class FollowsController {
  constructor(private readonly follows: FollowsService) {}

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

  @UseGuards(JwtAuthGuard)
  @Get('following')
  listFollowing(@CurrentUser() user: RequestUser) {
    return this.follows.listFollowing(user.userId);
  }

  @Get('followers')
  listFollowers(
    @Query('followeeType') followeeType: FolloweeType,
    @Query('followeeId') followeeId: string,
  ) {
    return this.follows.listFollowers(followeeType, followeeId);
  }
}
