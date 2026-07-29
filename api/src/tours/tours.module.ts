import { Module } from '@nestjs/common';
import { ToursController } from './tours.controller';
import { ToursService } from './tours.service';

// PrismaModule is @Global() (see prisma/prisma.module.ts) — no explicit
// import needed here, same as every other feature module in this app.
@Module({
  controllers: [ToursController],
  providers: [ToursService],
})
export class ToursModule {}
