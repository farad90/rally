import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser } from '../../auth/current-user.decorator';
import type { RequestUser } from '../../auth/current-user.decorator';
import { ResultsService } from './results.service';
import { SubmitResultDto } from './dto/submit-result.dto';
import { OverrideResultDto } from './dto/override-result.dto';
import { ScheduleFixtureDto } from './dto/schedule-fixture.dto';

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

// A sibling controller, not a sub-route of ResultsController above —
// scheduling isn't a result action, it's what starts the clock a result
// eventually gets reported against (v2.4 §1).
@UseGuards(JwtAuthGuard)
@Controller('fixtures/:fixtureId')
export class FixtureSchedulingController {
  constructor(private readonly results: ResultsService) {}

  @Post('schedule')
  schedule(
    @Param('fixtureId') fixtureId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: ScheduleFixtureDto,
  ) {
    return this.results.scheduleFixture(fixtureId, user.userId, {
      scheduledAt: new Date(dto.scheduledAt),
      venueId: dto.venueId,
      court: dto.court,
    });
  }
}
