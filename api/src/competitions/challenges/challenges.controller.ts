import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser } from '../../auth/current-user.decorator';
import type { RequestUser } from '../../auth/current-user.decorator';
import { ChallengesService } from './challenges.service';
import { IssueChallengeDto } from './dto/issue-challenge.dto';
import { RespondChallengeDto } from './dto/respond-challenge.dto';
import { DeclareLeaveDto } from './dto/declare-leave.dto';

@UseGuards(JwtAuthGuard)
@Controller()
export class ChallengesController {
  constructor(private readonly challenges: ChallengesService) {}

  @Get('stages/:stageId/challengeable')
  getChallengeable(
    @Param('stageId') stageId: string,
    @Query('entryId') entryId: string,
  ) {
    return this.challenges.getChallengeableEntries(stageId, entryId);
  }

  @Post('stages/:stageId/challenges')
  issue(
    @Param('stageId') stageId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: IssueChallengeDto,
  ) {
    return this.challenges.issueChallenge(
      stageId,
      user.userId,
      dto.challengerEntryId,
      dto.challengedEntryId,
    );
  }

  @Post('challenges/:id/respond')
  respond(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: RespondChallengeDto,
  ) {
    return this.challenges.respondToChallenge(id, user.userId, dto.accept);
  }

  @Post('challenges/:id/cancel')
  cancel(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.challenges.cancelChallenge(id, user.userId);
  }

  @Post('stages/:stageId/leaves')
  declareLeave(
    @Param('stageId') stageId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: DeclareLeaveDto,
  ) {
    return this.challenges.declareLeave(
      stageId,
      user.userId,
      dto.entryId,
      new Date(dto.startDate),
      new Date(dto.endDate),
    );
  }

  @Get('stages/:stageId/leave-balance')
  getLeaveBalance(
    @Param('stageId') stageId: string,
    @CurrentUser() user: RequestUser,
    @Query('entryId') entryId: string,
  ) {
    return this.challenges.getLeaveBalance(stageId, user.userId, entryId);
  }
}
