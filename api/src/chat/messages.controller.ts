import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { MessagesService } from './messages.service';
import { ProposeScheduleDto } from './dto/propose-schedule.dto';
import { PostScoreDto } from './dto/post-score.dto';

@UseGuards(JwtAuthGuard)
@Controller('conversations/:conversationId/messages')
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get()
  list(
    @Param('conversationId') conversationId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.messages.listMessages(conversationId, user.userId);
  }

  @Post('schedule')
  proposeSchedule(
    @Param('conversationId') conversationId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: ProposeScheduleDto,
  ) {
    return this.messages.proposeSchedule(conversationId, user.userId, dto);
  }

  @Post('score')
  postScore(
    @Param('conversationId') conversationId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: PostScoreDto,
  ) {
    return this.messages.postScore(conversationId, user.userId, dto.sets);
  }

  @Post('score/:messageId/confirm')
  confirmScore(
    @Param('conversationId') conversationId: string,
    @Param('messageId') messageId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.messages.confirmScore(conversationId, user.userId, messageId);
  }
}
