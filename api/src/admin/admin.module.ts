import { Module } from '@nestjs/common';
import { CommunitiesModule } from '../communities/communities.module';
import { AdminController } from './admin.controller';
import { AdminCommunitiesController } from './admin-communities.controller';
import { AdminCoachVerificationsController } from './admin-coach-verifications.controller';
import { AdminFeatureFlagsController } from './admin-feature-flags.controller';
import { AdminService } from './admin.service';
import { AdminActivitiesService } from './admin-activities.service';
import { AdminCommunitiesService } from './admin-communities.service';
import { AdminCoachVerificationsService } from './admin-coach-verifications.service';
import { AdminFeatureFlagsService } from './admin-feature-flags.service';

// PrismaModule is @Global() — no explicit import needed, same as every
// other feature module in this app. CommunitiesModule is imported
// specifically for TelegramVerifier (AdminCommunitiesService's bridge-status
// check, Phase B) — it now exports it alongside CommunitiesService.
@Module({
  imports: [CommunitiesModule],
  controllers: [
    AdminController,
    AdminCommunitiesController,
    AdminCoachVerificationsController,
    AdminFeatureFlagsController,
  ],
  providers: [
    AdminService,
    AdminActivitiesService,
    AdminCommunitiesService,
    AdminCoachVerificationsService,
    AdminFeatureFlagsService,
  ],
})
export class AdminModule {}
