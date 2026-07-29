import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import {
  ACCOUNT_DELETION_QUEUE,
  AccountDeletionService,
} from './account-deletion.service';

/**
 * Daily sweep — finds every `accountStatus = pending_deletion` row whose
 * `deletionScheduledAt` has passed and anonymizes each (see
 * AccountDeletionService.anonymizeUser / processDueDeletions). Re-running
 * this is always safe: a user already anonymized no longer matches the
 * `pending_deletion` filter, so there's nothing idempotency-unsafe here.
 */
@Processor(ACCOUNT_DELETION_QUEUE)
export class AccountDeletionProcessor extends WorkerHost {
  private readonly logger = new Logger(AccountDeletionProcessor.name);

  constructor(private readonly accountDeletion: AccountDeletionService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== 'sweep') {
      this.logger.warn(`Unknown account-deletion job: ${job.name}`);
      return;
    }
    const count = await this.accountDeletion.processDueDeletions();
    if (count > 0) {
      this.logger.log(`Account-deletion sweep anonymized ${count} account(s)`);
    }
  }
}
