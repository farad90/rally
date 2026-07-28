import { Module } from '@nestjs/common';
import { RegistrationController } from './registration.controller';
import { RegistrationService } from './registration.service';
import { CompetitionsEngineModule } from '../competitions-engine.module';
import { ChallengesModule } from '../challenges/challenges.module';

@Module({
  imports: [CompetitionsEngineModule, ChallengesModule],
  controllers: [RegistrationController],
  providers: [RegistrationService],
})
export class RegistrationModule {}
