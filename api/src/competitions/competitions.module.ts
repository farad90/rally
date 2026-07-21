import { Module } from '@nestjs/common';
import { CompetitionsController } from './competitions.controller';
import { CompetitionsService } from './competitions.service';
import { CompetitionsEngineModule } from './competitions-engine.module';
import { ChallengesModule } from './challenges/challenges.module';
import { DeadlinesModule } from './deadlines/deadlines.module';
import { ResultsController } from './results/results.controller';
import { ResultsService } from './results/results.service';

@Module({
  imports: [CompetitionsEngineModule, ChallengesModule, DeadlinesModule],
  controllers: [CompetitionsController, ResultsController],
  providers: [CompetitionsService, ResultsService],
  exports: [ResultsService],
})
export class CompetitionsModule {}
