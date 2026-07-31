import { Module } from '@nestjs/common';
import { CoachController } from './coach.controller';
import { CoachService } from './coach.service';

// PrismaModule is @Global() — no explicit import needed, same as every
// other feature module in this app.
@Module({
  controllers: [CoachController],
  providers: [CoachService],
})
export class CoachModule {}
