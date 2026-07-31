import { Module } from '@nestjs/common';
import { CommunitiesController } from './communities.controller';
import { CommunitiesService } from './communities.service';
import { TelegramVerifier } from './telegram-verifier';
import { RealTelegramVerifier } from './real-telegram-verifier';

@Module({
  controllers: [CommunitiesController],
  providers: [
    CommunitiesService,
    { provide: TelegramVerifier, useClass: RealTelegramVerifier },
  ],
  exports: [CommunitiesService, TelegramVerifier],
})
export class CommunitiesModule {}
