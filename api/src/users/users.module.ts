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
  exports: [UsersService],
})
export class UsersModule {}
