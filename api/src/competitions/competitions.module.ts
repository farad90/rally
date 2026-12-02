import { Module } from '@nestjs/common';
import { CompetitionsController } from './competitions.controller';
import { CompetitionsService } from './competitions.service';
import { CompetitionsEngineModule } from './competitions-engine.module';
import { ChallengesModule } from './challenges/challenges.module';
import { DeadlinesModule } from './deadlines/deadlines.module';
import { BoxRolloverModule } from './box-rollover/box-rollover.module';
import {
  ResultsController,
  FixtureSchedulingController,
} from './results/results.controller';
import { ResultsService } from './results/results.service';
import { CharterService } from './charter/charter.service';
import { RegistrationModule } from './registration/registration.module';
import { SocialModule } from '../social/social.module';
import { CommunitiesModule } from '../communities/communities.module';
import { MatchesController } from './matches.controller';
import { GuestPlayersModule } from '../guest-players/guest-players.module';

import { OrderOfPlayService } from './order-of-play/order-of-play.service';

@Module({
  imports: [
    CompetitionsEngineModule,
    ChallengesModule,
    DeadlinesModule,
    BoxRolloverModule,
    RegistrationModule,
    // Phase 5 item 4 — CompetitionsService.redactFixtureResultsForPrivacy
    // needs ProfileVisibilityService.canViewParticipantResult. No cycle:
    // SocialModule imports nothing from competitions/.
    SocialModule,
    // Phase 2 (Community Founder/Admin permissions) — CompetitionsService
    // needs CommunitiesService.assertPermission('manage_competitions') for
    // the real authorization check `create()` was previously missing
    // entirely. No cycle: CommunitiesModule imports nothing from
    // competitions/, same shape as the SocialModule import above.
    CommunitiesModule,
    // Competition entries may name participants who have no account.
    GuestPlayersModule,
  ],
  controllers: [
    CompetitionsController,
    ResultsController,
    FixtureSchedulingController,
    MatchesController,
  ],
  providers: [
    CompetitionsService,
    ResultsService,
    CharterService,
    OrderOfPlayService,
  ],
  exports: [ResultsService],
})
export class CompetitionsModule {}
