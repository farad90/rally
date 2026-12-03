import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { OptionalCurrentUser } from '../auth/optional-current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { CompetitionsService } from './competitions.service';
import { CreateCompetitionDto } from './dto/create-competition.dto';
import { ProgressionService } from './progression.service';
import { CharterService } from './charter/charter.service';
import { OrderOfPlayService } from './order-of-play/order-of-play.service';
import { OrderOfPlayDto } from './order-of-play/order-of-play.dto';

@Controller('competitions')
export class CompetitionsController {
  constructor(
    private readonly competitions: CompetitionsService,
    private readonly progression: ProgressionService,
    private readonly charter: CharterService,
    private readonly orderOfPlay: OrderOfPlayService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateCompetitionDto) {
    return this.competitions.create(user.userId, dto);
  }

  // Discovery/search — Roadmap V2 follow-up. OptionalJwtAuthGuard so an
  // anonymous caller still sees every standalone/public-community
  // competition, same convention as GET /competitions/:id above.
  @UseGuards(OptionalJwtAuthGuard)
  @Get()
  list(
    @OptionalCurrentUser() user?: RequestUser,
    @Query('q') q?: string,
    @Query('sportId') sportId?: string,
    @Query('communityId') communityId?: string,
  ) {
    return this.competitions.list(user?.userId ?? null, {
      q,
      sportId,
      communityId,
    });
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id')
  async get(
    @Param('id') id: string,
    @OptionalCurrentUser() user?: RequestUser,
  ) {
    await this.competitions.assertViewable(id, user?.userId ?? null);
    // Phase 5 item 4 — explicit `user?.userId ?? null` (never omitted) so
    // getById's per-fixture privacy redaction always runs on this public
    // route, regardless of whether the caller is authenticated.
    return this.competitions.getById(id, undefined, user?.userId ?? null);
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

  // The whole plan is replaced in one call; see OrderOfPlayService.
  @UseGuards(JwtAuthGuard)
  @Put(':id/order-of-play')
  setOrderOfPlay(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: OrderOfPlayDto,
  ) {
    return this.orderOfPlay.save(id, user.userId, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post('stages/:stageId/end-ladder-cycle')
  endLadderCycle(
    @Param('stageId') stageId: string,
    @Body('topN') topN: number,
    @CurrentUser() user: RequestUser,
  ) {
    return this.progression.endLadderCycleWithTopNKnockout(
      stageId,
      topN,
      user.userId,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('stages/:stageId/advance-to-knockout')
  advanceToKnockout(
    @Param('stageId') stageId: string,
    @Body('advancingPerGroup') advancingPerGroup: number,
    @CurrentUser() user: RequestUser,
  ) {
    return this.progression.advancePoolToKnockout(
      stageId,
      advancingPerGroup,
      user.userId,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('stages/:stageId/tie-order')
  setTieOrder(
    @Param('stageId') stageId: string,
    @Body('entryIds') entryIds: string[],
    @CurrentUser() user: RequestUser,
  ) {
    return this.progression.setTieOrder(stageId, entryIds, user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('stages/:stageId/advance-qualifiers')
  advanceQualifiers(
    @Param('stageId') stageId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.progression.advanceQualifiersToMain(stageId, user.userId);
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
