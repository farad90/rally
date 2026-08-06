import {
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
import { LikesService } from './likes.service';

const DEFAULT_LIKERS_LIMIT = 30;
const MAX_LIKERS_LIMIT = 50;

@UseGuards(JwtAuthGuard)
@Controller('activities/:activityId/likes')
export class LikesController {
  constructor(private readonly likes: LikesService) {}

  @Get()
  summary(
    @Param('activityId') activityId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.likes.summary(activityId, user.userId);
  }

  // §14.4 — the likes-list modal's data source. A separate path from the
  // plain GET above (deliberately not a shape change to that existing
  // `{count, likedByMe}` summary contract) — same cursor convention
  // ActivityController.listFeed already established.
  @Get('list')
  list(
    @Param('activityId') activityId: string,
    @Query('before') before?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = Math.min(
      Math.max(parseInt(limit ?? '', 10) || DEFAULT_LIKERS_LIMIT, 1),
      MAX_LIKERS_LIMIT,
    );
    return this.likes.listLikers(activityId, {
      before: before ? new Date(before) : undefined,
      limit: parsedLimit,
    });
  }

  @Post()
  like(
    @Param('activityId') activityId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.likes.like(activityId, user.userId);
  }

  @Delete()
  unlike(
    @Param('activityId') activityId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.likes.unlike(activityId, user.userId);
  }
}
