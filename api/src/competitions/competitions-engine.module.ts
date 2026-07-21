import { Module } from '@nestjs/common';
import { SeedingService } from './seeding.service';
import { StandingsService } from './standings.service';
import { ProgressionService } from './progression.service';

/**
 * Foundational engine services (seeding, StandingPolicy, ProgressionRule
 * evaluation) with no dependency on Challenges/Deadlines/Results — kept
 * separate so those modules can depend on this one without a circular
 * module graph (ChallengesService needs to schedule deadline jobs;
 * DeadlinesProcessor needs to call back into ChallengesService/
 * StandingsService — this module is the shared base both sit on top of).
 */
@Module({
  providers: [SeedingService, StandingsService, ProgressionService],
  exports: [SeedingService, StandingsService, ProgressionService],
})
export class CompetitionsEngineModule {}
