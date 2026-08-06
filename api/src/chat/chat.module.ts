import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConversationsController } from './conversations.controller';
import { ConversationsService } from './conversations.service';
import { MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';
import {
  FRIENDLY_MATCH_EXPIRY_QUEUE,
  FriendlyMatchExpiryService,
} from './friendly-match-expiry.service';
import { FriendlyMatchExpiryProcessor } from './friendly-match-expiry.processor';
import { CompetitionsModule } from '../competitions/competitions.module';
import { DeadlinesModule } from '../competitions/deadlines/deadlines.module';

// Global (like ActivityModule/NotificationsModule, Phase 5) — auto-
// provisioning triggers (challenge accepted, training request accepted)
// live inside ChallengesService/RelationshipsService, otherwise-unrelated
// services that need to open a dm and post a message. Chat itself imports
// CompetitionsModule (for ResultsService — real score submission when a
// message is fixture-linked) and DeadlinesModule (to finally schedule the
// resultReportingWindowHours job once a real match gets scheduled through
// chat, closing the gap flagged in Phase 3). This one-directional import
// (Chat -> Competitions) plus Chat's global exports is what lets
// ChallengesService use Chat without Competitions importing Chat back.
// Player Connection & Game Discovery v1 §8.1 adds FriendlyMatchExpiryService
// (+ its own queue/processor) for the friendly_match_proposal auto-expiry
// sweep — not exported, nothing outside chat/ needs it.
@Global()
@Module({
  imports: [
    CompetitionsModule,
    DeadlinesModule,
    BullModule.registerQueue({ name: FRIENDLY_MATCH_EXPIRY_QUEUE }),
  ],
  controllers: [ConversationsController, MessagesController],
  providers: [
    ConversationsService,
    MessagesService,
    FriendlyMatchExpiryService,
    FriendlyMatchExpiryProcessor,
  ],
  exports: [ConversationsService, MessagesService],
})
export class ChatModule {}
