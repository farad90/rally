import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AccountDeletionController } from './account-deletion.controller';
import {
  ACCOUNT_DELETION_QUEUE,
  AccountDeletionService,
} from './account-deletion.service';
import { AccountDeletionProcessor } from './account-deletion.processor';
import { AuthModule } from '../auth/auth.module';

/** Phase 2 — Settings & Feature Additions: Delete Account Flow. Depends
 *  only on AuthModule (for SessionService, to revoke sessions on
 *  deactivate/anonymize) — no dependency on UsersModule, so UsersModule
 *  importing this one (to route UsersService.deleteMe through
 *  AccountDeletionService.deleteImmediately) stays acyclic. */
@Module({
  imports: [
    AuthModule,
    BullModule.registerQueue({ name: ACCOUNT_DELETION_QUEUE }),
  ],
  controllers: [AccountDeletionController],
  providers: [AccountDeletionService, AccountDeletionProcessor],
  exports: [AccountDeletionService],
})
export class AccountDeletionModule {}
