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
import { CommentLikesService } from './comment-likes.service';

@UseGuards(JwtAuthGuard)
@Controller('comments/:commentId/likes')
export class CommentLikesController {
  constructor(private readonly likes: CommentLikesService) {}

  @Get()
  summary(
    @Param('commentId') commentId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.likes.summary(commentId, user.userId);
  }

  @Post()
  like(
    @Param('commentId') commentId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.likes.like(commentId, user.userId);
  }

  @Delete()
  unlike(
    @Param('commentId') commentId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.likes.unlike(commentId, user.userId);
  }
}
