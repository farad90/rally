import { Module } from '@nestjs/common';
import { PlayerTraitsController } from './player-traits.controller';
import { PlayerTraitsService } from './player-traits.service';

@Module({
  controllers: [PlayerTraitsController],
  providers: [PlayerTraitsService],
})
export class PlayerTraitsModule {}
