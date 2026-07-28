import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { BOX_ROLLOVER_QUEUE, BoxRolloverService } from './box-rollover.service';
import { BoxRolloverProcessor } from './box-rollover.processor';
import { CompetitionsEngineModule } from '../competitions-engine.module';

@Module({
  imports: [
    BullModule.registerQueue({ name: BOX_ROLLOVER_QUEUE }),
    CompetitionsEngineModule,
  ],
  providers: [BoxRolloverService, BoxRolloverProcessor],
  exports: [BoxRolloverService],
})
export class BoxRolloverModule {}
