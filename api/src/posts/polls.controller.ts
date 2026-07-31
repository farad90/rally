import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { PollsService } from './polls.service';
import { CreatePollDto } from './dto/create-poll.dto';
import { VotePollDto } from './dto/vote-poll.dto';

@UseGuards(JwtAuthGuard)
@Controller()
export class PollsController {
  constructor(private readonly polls: PollsService) {}

  @Post('communities/:communityId/polls')
  create(
    @Param('communityId') communityId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: CreatePollDto,
  ) {
    return this.polls.create(communityId, user.userId, dto);
  }

  @Post('polls/:pollId/vote')
  vote(
    @Param('pollId') pollId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: VotePollDto,
  ) {
    return this.polls.vote(pollId, user.userId, dto.optionIndex);
  }
}
