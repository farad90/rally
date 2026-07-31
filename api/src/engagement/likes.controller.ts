import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { LikesService } from './likes.service';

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
