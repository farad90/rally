import { Global, Module } from '@nestjs/common';
import { ActivityService } from './activity.service';

// Global, like PrismaModule — Activity creation is called from many
// otherwise-unrelated services (challenges, results, memberships), and
// routing it through explicit per-module imports would recreate the exact
// circular-dependency mess Phase 3's DeadlinesModule/ChallengesModule
// needed forwardRef to avoid. One canonical Activity Engine, injectable
// anywhere, matches its own "single source of truth" design.
@Global()
@Module({
  providers: [ActivityService],
  exports: [ActivityService],
})
export class ActivityModule {}
