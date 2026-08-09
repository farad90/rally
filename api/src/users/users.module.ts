import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { MeAggregatesService } from './me-aggregates.service';
import { AuthModule } from '../auth/auth.module';
import { AccountDeletionModule } from '../account-deletion/account-deletion.module';

@Module({
  imports: [AuthModule, AccountDeletionModule],
  controllers: [UsersController],
  providers: [UsersService, MeAggregatesService],
  // MeAggregatesService is also consumed by social/profiles.controller.ts
  // (Rally UX/Product PRD Phase 4 — Match History/Active Competitions/
  // Communities, all tier-gated the same way a profile's other fields are).
  exports: [UsersService, MeAggregatesService],
})
export class UsersModule {}
