import { Module } from '@nestjs/common';
import { GuestPlayersController } from './guest-players.controller';
import { GuestPlayersService } from './guest-players.service';

@Module({
  controllers: [GuestPlayersController],
  providers: [GuestPlayersService],
  exports: [GuestPlayersService],
})
export class GuestPlayersModule {}
