import { Module } from '@nestjs/common';
import { CommunitiesController } from './communities.controller';
import { CommunitiesService } from './communities.service';
import { TelegramVerifier, StubTelegramVerifier } from './telegram-verifier';

@Module({
  controllers: [CommunitiesController],
  providers: [
    CommunitiesService,
    { provide: TelegramVerifier, useClass: StubTelegramVerifier },
  ],
  exports: [CommunitiesService],
})
export class CommunitiesModule {}
