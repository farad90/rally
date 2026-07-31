import { Module } from '@nestjs/common';
import { CommunitiesModule } from '../communities/communities.module';
import { AnnouncementsController } from './announcements.controller';
import { AnnouncementsService } from './announcements.service';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { PollsController } from './polls.controller';
import { PollsService } from './polls.service';
import { NewsController } from './news.controller';
import { NewsService } from './news.service';

// PrismaModule/ActivityModule/NotificationsModule are all @Global() — the
// only real import needed is CommunitiesModule, for assertManager/
// assertAnyManager (B9, Roadmap V2).
@Module({
  imports: [CommunitiesModule],
  controllers: [
    AnnouncementsController,
    EventsController,
    PollsController,
    NewsController,
  ],
  providers: [AnnouncementsService, EventsService, PollsService, NewsService],
})
export class PostsModule {}
