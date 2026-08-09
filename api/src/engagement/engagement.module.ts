import { Module } from '@nestjs/common';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';
import { LikesController } from './likes.controller';
import { LikesService } from './likes.service';
import { CommentLikesController } from './comment-likes.controller';
import { CommentLikesService } from './comment-likes.service';
import { CommentReportsController } from './comment-reports.controller';
import { CommentReportsService } from './comment-reports.service';
import { EngagementNotifierService } from './engagement-notifier.service';
import { CommunitiesModule } from '../communities/communities.module';

// PrismaModule, ActivityModule, and NotificationsModule are all @Global()
// (see their own module files), the same precedent every other feature
// module touching Activity/notifications already relies on. Phase 2
// (Community Founder/Admin permissions) adds CommunitiesModule —
// CommentsService.isCommunityAdmin now defers to
// CommunitiesService.hasPermission instead of its own duplicated inline
// query. No cycle: CommunitiesModule imports nothing from engagement/.
@Module({
  imports: [CommunitiesModule],
  controllers: [
    CommentsController,
    LikesController,
    CommentLikesController,
    CommentReportsController,
  ],
  providers: [
    CommentsService,
    LikesService,
    CommentLikesService,
    CommentReportsService,
    EngagementNotifierService,
  ],
})
export class EngagementModule {}
