import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import {
  FRIENDLY_MATCH_EXPIRY_QUEUE,
  FriendlyMatchExpiryService,
} from './friendly-match-expiry.service';

@Processor(FRIENDLY_MATCH_EXPIRY_QUEUE)
export class FriendlyMatchExpiryProcessor extends WorkerHost {
  private readonly logger = new Logger(FriendlyMatchExpiryProcessor.name);

  constructor(private readonly expiry: FriendlyMatchExpiryService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== 'sweep') {
      this.logger.warn(`Unknown friendly-match-expiry job: ${job.name}`);
      return;
    }
    const count = await this.expiry.processExpirySweep();
    if (count > 0) {
      this.logger.log(`Friendly-match expiry sweep expired ${count} invite(s)`);
    }
  }
}
