import { Module } from '@nestjs/common';
import { RelationshipsController } from './relationships.controller';
import { RelationshipsService } from './relationships.service';
import { FollowsController } from './follows.controller';
import { FollowsService } from './follows.service';
import { ProfilesController } from './profiles.controller';
import { ProfileVisibilityService } from './profile-visibility.service';
import { UsersModule } from '../users/users.module';

@Module({
  // UsersModule for MeAggregatesService (Rally UX/Product PRD Phase 4 —
  // ProfilesController's new Match History/Active Competitions/Communities
  // routes). No cycle: UsersModule imports only AuthModule/
  // AccountDeletionModule, neither of which imports SocialModule.
  imports: [UsersModule],
  controllers: [RelationshipsController, FollowsController, ProfilesController],
  providers: [RelationshipsService, FollowsService, ProfileVisibilityService],
  exports: [ProfileVisibilityService],
})
export class SocialModule {}
