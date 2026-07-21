import { Global, Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { PushNotifier, StubPushNotifier } from './push-notifier';
import { TelegramNotifier, StubTelegramNotifier } from './telegram-notifier';

// Global for the same reason as ActivityModule — notification triggers
// live inside otherwise-unrelated services (challenges, relationships,
// memberships) and a real notification pipeline is exactly the kind of
// cross-cutting concern explicit per-module imports would tangle badly.
@Global()
@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    { provide: PushNotifier, useClass: StubPushNotifier },
    { provide: TelegramNotifier, useClass: StubTelegramNotifier },
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
