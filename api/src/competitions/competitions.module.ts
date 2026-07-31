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
  ],
  controllers: [
    CompetitionsController,
    ResultsController,
    FixtureSchedulingController,
  ],
  providers: [CompetitionsService, ResultsService, CharterService],
  exports: [ResultsService],
})
export class CompetitionsModule {}
