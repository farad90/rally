import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import {
  PARTNER_REQUEST_EXPIRY_QUEUE,
  PartnerRequestsService,
} from './partner-requests.service';

/**
 * v1 doc §9.4 — periodic sweep, mirrors AccountDeletionProcessor's own
 * shape exactly (one repeatable 'sweep' job, re-checked state each fire).
 */
@Processor(PARTNER_REQUEST_EXPIRY_QUEUE)
export class PartnerRequestsExpiryProcessor extends WorkerHost {
  private readonly logger = new Logger(PartnerRequestsExpiryProcessor.name);

  constructor(private readonly partnerRequests: PartnerRequestsService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== 'sweep') {
      this.logger.warn(`Unknown partner-request-expiry job: ${job.name}`);
      return;
    }
    const count = await this.partnerRequests.processExpirySweep();
    if (count > 0) {
      this.logger.log(
        `Partner-request expiry sweep archived ${count} request(s)`,
      );
    }
  }
}
