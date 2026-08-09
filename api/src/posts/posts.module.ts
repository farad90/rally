import { Module } from '@nestjs/common';
import { CommunitiesModule } from '../communities/communities.module';
import { AnnouncementsController } from './announcements.controller';
import { AnnouncementsService } from './announcements.service';
import { EventsController } from './events.controller';
import { EventDetailController } from './event-detail.controller';
import { EventsService } from './events.service';
import { PollsController } from './polls.controller';
import { PollsService } from './polls.service';
import { NewsController } from './news.controller';
import { NewsService } from './news.service';

// PrismaModule/ActivityModule/NotificationsModule are all @Global() — the
// only real import needed is CommunitiesModule, for assertPermission/
// assertAnyPermission/assertCommunityViewable (B9, Roadmap V2; Phase 2
// and Phase 3 of the Rally UX/Product PRD).
@Module({
  imports: [CommunitiesModule],
  controllers: [
    AnnouncementsController,
    EventsController,
    EventDetailController,
    PollsController,
    NewsController,
  ],
  providers: [AnnouncementsService, EventsService, PollsService, NewsService],
})
export class PostsModule {}
