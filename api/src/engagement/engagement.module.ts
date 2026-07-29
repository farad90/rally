import { Module } from '@nestjs/common';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';
import { LikesController } from './likes.controller';
import { LikesService } from './likes.service';
import { EngagementNotifierService } from './engagement-notifier.service';

// No `imports` array needed — PrismaModule, ActivityModule, and
// NotificationsModule are all @Global() (see their own module files), the
// same precedent every other feature module touching Activity/
// notifications already relies on.
@Module({
  controllers: [CommentsController, LikesController],
  providers: [CommentsService, LikesService, EngagementNotifierService],
})
export class EngagementModule {}
