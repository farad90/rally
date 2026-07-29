import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { AccountDeletionService } from './account-deletion.service';
import { DeletionFeedbackDto } from './dto/deletion-feedback.dto';
import { RequestDeletionDto } from './dto/request-deletion.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';

/** Phase 2 — Settings & Feature Additions: Delete Account Flow. All four
 *  endpoints are authenticated, same JwtAuthGuard + @CurrentUser pattern as
 *  UsersController/MediaController — every action here always targets the
 *  caller's own account, never a userId route param. */
@UseGuards(JwtAuthGuard)
@Controller('account')
export class AccountDeletionController {
  constructor(private readonly accountDeletion: AccountDeletionService) {}

  @Post('deletion/feedback')
  submitFeedback(
    @CurrentUser() user: RequestUser,
    @Body() dto: DeletionFeedbackDto,
  ) {
    return this.accountDeletion.submitFeedback(user.userId, dto);
  }

  @Post('deactivate')
  deactivate(@CurrentUser() user: RequestUser) {
    return this.accountDeletion.deactivate(user.userId);
  }

  @Post('request-deletion')
  requestDeletion(
    @CurrentUser() user: RequestUser,
    @Body() dto: RequestDeletionDto,
  ) {
    return this.accountDeletion.requestDeletion(user.userId, dto);
  }

  @Post('cancel-deletion')
  cancelDeletion(@CurrentUser() user: RequestUser) {
    return this.accountDeletion.cancelDeletion(user.userId);
  }
}
