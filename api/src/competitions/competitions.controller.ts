import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { CompetitionsService } from './competitions.service';
import { CreateCompetitionDto } from './dto/create-competition.dto';
import { ProgressionService } from './progression.service';

@Controller('competitions')
export class CompetitionsController {
  constructor(
    private readonly competitions: CompetitionsService,
    private readonly progression: ProgressionService,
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
}
