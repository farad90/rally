import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser } from '../../auth/current-user.decorator';
import type { RequestUser } from '../../auth/current-user.decorator';
import { ResultsService } from './results.service';
import { SubmitResultDto } from './dto/submit-result.dto';
import { OverrideResultDto } from './dto/override-result.dto';

@UseGuards(JwtAuthGuard)
@Controller('fixtures/:fixtureId/result')
export class ResultsController {
  constructor(private readonly results: ResultsService) {}

  // dto.sets is reporter-relative { you, opp } — see ResultsService.submitResult.
  @Post()
  submit(
    @Param('fixtureId') fixtureId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: SubmitResultDto,
  ) {
    return this.results.submitResult(fixtureId, user.userId, dto.sets);
  }

  @Post('confirm')
  confirm(
    @Param('fixtureId') fixtureId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.results.confirmResult(fixtureId, user.userId);
  }

  @Post('dispute')
  dispute(
    @Param('fixtureId') fixtureId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.results.disputeResult(fixtureId, user.userId);
  }

  @Post('override')
  override(
    @Param('fixtureId') fixtureId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: OverrideResultDto,
  ) {
    return this.results.organizerOverride(fixtureId, user.userId, dto.sets);
  }
}
