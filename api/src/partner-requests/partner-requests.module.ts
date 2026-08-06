import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PartnerRequestsController } from './partner-requests.controller';
import {
  PARTNER_REQUEST_EXPIRY_QUEUE,
  PartnerRequestsService,
} from './partner-requests.service';
import { PartnerRequestsExpiryProcessor } from './partner-requests-expiry.processor';

@Module({
  imports: [BullModule.registerQueue({ name: PARTNER_REQUEST_EXPIRY_QUEUE })],
  controllers: [PartnerRequestsController],
  providers: [PartnerRequestsService, PartnerRequestsExpiryProcessor],
})
export class PartnerRequestsModule {}
