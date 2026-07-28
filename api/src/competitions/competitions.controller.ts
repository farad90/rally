import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { CompetitionsService } from './competitions.service';
import { CreateCompetitionDto } from './dto/create-competition.dto';
import { ProgressionService } from './progression.service';
import { CharterService } from './charter/charter.service';

@Controller('competitions')
export class CompetitionsController {
  constructor(
    private readonly competitions: CompetitionsService,
    private readonly progression: ProgressionService,
    private readonly charter: CharterService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateCompetitionDto) {
    return this.competitions.create(user.userId, dto);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.competitions.getById(id);
  }

  // Unauthenticated by design, same precedent as GET /activities/:id/card:
  // the charter-render screen (app/charter-render/[competitionId].tsx) is
  // hit by a headless browser with no Rally session, and the data itself
  // is about to be posted publicly into the Activity's own Telegram group
  // anyway (v2.3 §3).
  @Get(':id/charter')
  getCharter(@Param('id') id: string) {
    return this.charter.getCharterData(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('stages/:stageId/end-ladder-cycle')
  endLadderCycle(
    @Param('stageId') stageId: string,
    @Body('topN') topN: number,
  ) {
    return this.progression.endLadderCycleWithTopNKnockout(stageId, topN);
  }

  @UseGuards(JwtAuthGuard)
  @Post('stages/:stageId/advance-to-knockout')
  advanceToKnockout(
    @Param('stageId') stageId: string,
    @Body('advancingPerGroup') advancingPerGroup: number,
  ) {
    return this.progression.advancePoolToKnockout(stageId, advancingPerGroup);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/box-league/close-cycle')
  closeBoxLeagueCycle(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.progression.closeBoxLeagueCycle(id, user.userId);
  }
}
