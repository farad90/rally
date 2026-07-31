import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { PushNotifier, StubPushNotifier } from './push-notifier';
import { TelegramNotifier } from './telegram-notifier';
import {
  RealTelegramNotifier,
  TELEGRAM_NOTIFICATIONS_QUEUE,
} from './real-telegram-notifier';
import {
  TelegramCardPosterService,
  TELEGRAM_CARD_QUEUE,
} from './telegram-card-poster';
import {
  TelegramCharterPosterService,
  TELEGRAM_CHARTER_QUEUE,
} from './telegram-charter-poster';

// Global for the same reason as ActivityModule — notification triggers
// live inside otherwise-unrelated services (challenges, relationships,
// memberships) and a real notification pipeline is exactly the kind of
// cross-cutting concern explicit per-module imports would tangle badly.
@Global()
@Module({
  imports: [
    BullModule.registerQueue({ name: TELEGRAM_NOTIFICATIONS_QUEUE }),
    BullModule.registerQueue({ name: TELEGRAM_CARD_QUEUE }),
    BullModule.registerQueue({ name: TELEGRAM_CHARTER_QUEUE }),
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    { provide: PushNotifier, useClass: StubPushNotifier },
    { provide: TelegramNotifier, useClass: RealTelegramNotifier },
    TelegramCardPosterService,
    TelegramCharterPosterService,
  ],
  exports: [
    NotificationsService,
    TelegramCardPosterService,
    TelegramCharterPosterService,
  ],
})
export class NotificationsModule {}
