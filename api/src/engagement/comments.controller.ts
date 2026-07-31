import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { CommentsService } from './comments.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';

@UseGuards(JwtAuthGuard)
@Controller()
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Get('activities/:activityId/comments')
  list(
    @Param('activityId') activityId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.comments.list(activityId, user.userId);
  }

  @Post('activities/:activityId/comments')
  create(
    @Param('activityId') activityId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: CreateCommentDto,
  ) {
    return this.comments.create(activityId, user.userId, dto.content);
  }

  @Patch('comments/:id')
  edit(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: UpdateCommentDto,
  ) {
    return this.comments.editComment(id, user.userId, dto.content);
  }

  @Delete('comments/:id')
  remove(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.comments.deleteComment(id, user.userId);
  }
}
