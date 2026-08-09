import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import {
  CommentsService,
  DEFAULT_COMMENTS_LIMIT,
  MAX_COMMENTS_LIMIT,
} from './comments.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';

@UseGuards(JwtAuthGuard)
@Controller()
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  // Instagram-style comments rebuild — top-level comments only,
  // cursor-paginated (same before/limit + nextBefore convention as every
  // other list endpoint in this app). Replies are a separate endpoint
  // below, fetched on demand ("View N replies"), never eagerly here.
  @Get('activities/:activityId/comments')
  list(
    @Param('activityId') activityId: string,
    @CurrentUser() user: RequestUser,
    @Query('before') before?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = Math.min(
      Math.max(parseInt(limit ?? '', 10) || DEFAULT_COMMENTS_LIMIT, 1),
      MAX_COMMENTS_LIMIT,
    );
    return this.comments.listTopLevel(activityId, user.userId, {
      before: before ? new Date(before) : undefined,
      limit: parsedLimit,
    });
  }

  @Get('comments/:id/replies')
  listReplies(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.comments.listReplies(id, user.userId);
  }

  @Post('activities/:activityId/comments')
  create(
    @Param('activityId') activityId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: CreateCommentDto,
  ) {
    return this.comments.create(
      activityId,
      user.userId,
      dto.content,
      dto.parentCommentId,
      dto.mentionedUserIds,
    );
  }

  @Patch('comments/:id')
  edit(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: UpdateCommentDto,
  ) {
    return this.comments.editComment(
      id,
      user.userId,
      dto.content,
      dto.mentionedUserIds,
    );
  }

  @Delete('comments/:id')
  remove(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.comments.deleteComment(id, user.userId);
  }
}
