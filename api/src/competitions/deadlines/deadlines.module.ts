import { forwardRef, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { DeadlinesService, DEADLINES_QUEUE } from './deadlines.service';
import { DeadlinesProcessor } from './deadlines.processor';
import { ChallengesModule } from '../challenges/challenges.module';
import { CompetitionsEngineModule } from '../competitions-engine.module';

@Module({
  imports: [
    BullModule.registerQueue({ name: DEADLINES_QUEUE }),
    forwardRef(() => ChallengesModule),
    CompetitionsEngineModule,
  ],
  providers: [DeadlinesService, DeadlinesProcessor],
  exports: [DeadlinesService],
})
export class DeadlinesModule {}
