import { Module } from '@nestjs/common';
import { RelationshipsController } from './relationships.controller';
import { RelationshipsService } from './relationships.service';
import { FollowsController } from './follows.controller';
import { FollowsService } from './follows.service';
import { ProfilesController } from './profiles.controller';
import { ProfileVisibilityService } from './profile-visibility.service';

@Module({
  controllers: [RelationshipsController, FollowsController, ProfilesController],
  providers: [RelationshipsService, FollowsService, ProfileVisibilityService],
  exports: [ProfileVisibilityService],
})
export class SocialModule {}
