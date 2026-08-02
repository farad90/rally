import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { NotificationsController } from './notifications.controller';
import { PushTokenController } from './push-token.controller';
import { NotificationsService } from './notifications.service';
import { PushNotifier, RealPushNotifier } from './push-notifier';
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

// Roadmap V2 C8 — every job on these three queues is a "call the Telegram
// Bot API" job (DM, card post, charter post), all exposed to the exact
// same transient-failure shape (a 429, a momentary network blip) with no
// retry today: `queue.add()` never set `attempts`, so BullMQ's own default
// (attempts: 1) meant one failure = permanently lost. One shared
// defaultJobOptions covers all three rather than repeating it at every
// `queue.add()` call site (real-telegram-notifier.ts,
// telegram-card-poster.ts, telegram-charter-poster.ts) — a job-level
// override is still possible later if a queue ever needs a different
// policy, none do today. `removeOnFail`/`removeOnComplete` are bounded
// (unset means BullMQ keeps every job in Redis forever — a real,
// unbounded memory leak this task closes incidentally) — the bounded
// failed set IS this system's dead-letter queue, no separate table/queue
// was built for it; bot/src/job-failure-logging.ts distinguishes a
// still-retrying failure from one that's exhausted every attempt and now
// sits there for good.
const TELEGRAM_QUEUE_JOB_OPTIONS = {
  attempts: 5,
  backoff: { type: 'exponential' as const, delay: 5_000 },
  removeOnComplete: { count: 1000 },
  removeOnFail: { count: 1000 },
};

// Global for the same reason as ActivityModule — notification triggers
// live inside otherwise-unrelated services (challenges, relationships,
// memberships) and a real notification pipeline is exactly the kind of
// cross-cutting concern explicit per-module imports would tangle badly.
@Global()
@Module({
  imports: [
    BullModule.registerQueue({
      name: TELEGRAM_NOTIFICATIONS_QUEUE,
      defaultJobOptions: TELEGRAM_QUEUE_JOB_OPTIONS,
    }),
    BullModule.registerQueue({
      name: TELEGRAM_CARD_QUEUE,
      defaultJobOptions: TELEGRAM_QUEUE_JOB_OPTIONS,
    }),
    BullModule.registerQueue({
      name: TELEGRAM_CHARTER_QUEUE,
      defaultJobOptions: TELEGRAM_QUEUE_JOB_OPTIONS,
    }),
  ],
  controllers: [NotificationsController, PushTokenController],
  providers: [
    NotificationsService,
    // Roadmap V2 A12/1.2 — real is the default binding (same convention as
    // RealTelegramNotifier); RealPushNotifier no-ops gracefully for any
    // user with zero registered device tokens, so this never breaks
    // local dev/CI/staging without real push setup.
    { provide: PushNotifier, useClass: RealPushNotifier },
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
