import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { MessagesService } from './messages.service';
import { ProposeScheduleDto } from './dto/propose-schedule.dto';
import { PostScoreDto } from './dto/post-score.dto';
import { ProposeFriendlyMatchDto } from './dto/propose-friendly-match.dto';
import { RespondFriendlyMatchDto } from './dto/respond-friendly-match.dto';

const DEFAULT_MESSAGE_LIMIT = 50;
const MAX_MESSAGE_LIMIT = 100;

@UseGuards(JwtAuthGuard)
@Controller('conversations/:conversationId/messages')
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get()
  list(
    @Param('conversationId') conversationId: string,
    @CurrentUser() user: RequestUser,
    @Query('before') before?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = Math.min(
      Math.max(parseInt(limit ?? '', 10) || DEFAULT_MESSAGE_LIMIT, 1),
      MAX_MESSAGE_LIMIT,
    );
    const parsedBefore = before ? new Date(before) : undefined;
    return this.messages.listMessages(conversationId, user.userId, {
      before: parsedBefore,
      limit: parsedLimit,
    });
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

  @Post('friendly-match')
  proposeFriendlyMatch(
    @Param('conversationId') conversationId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: ProposeFriendlyMatchDto,
  ) {
    return this.messages.proposeFriendlyMatch(conversationId, user.userId, dto);
  }

  @Post('friendly-match/:messageId/accept')
  acceptFriendlyMatch(
    @Param('conversationId') conversationId: string,
    @Param('messageId') messageId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: RespondFriendlyMatchDto,
  ) {
    return this.messages.respondToFriendlyMatch(
      conversationId,
      user.userId,
      messageId,
      true,
      dto.partnerUserId,
    );
  }

  @Post('friendly-match/:messageId/decline')
  declineFriendlyMatch(
    @Param('conversationId') conversationId: string,
    @Param('messageId') messageId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.messages.respondToFriendlyMatch(
      conversationId,
      user.userId,
      messageId,
      false,
    );
  }
}
