import { forwardRef, Module } from '@nestjs/common';
import { ChallengesService } from './challenges.service';
import { ChallengesController } from './challenges.controller';
import { DeadlinesModule } from '../deadlines/deadlines.module';

@Module({
  imports: [forwardRef(() => DeadlinesModule)],
  controllers: [ChallengesController],
  providers: [ChallengesService],
  exports: [ChallengesService],
})
export class ChallengesModule {}
