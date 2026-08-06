import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { CommentReportsService } from './comment-reports.service';
import { ReportCommentDto } from './dto/report-comment.dto';

@UseGuards(JwtAuthGuard)
@Controller('comments/:commentId/report')
export class CommentReportsController {
  constructor(private readonly reports: CommentReportsService) {}

  @Post()
  report(
    @Param('commentId') commentId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: ReportCommentDto,
  ) {
    return this.reports.report(commentId, user.userId, dto.reason);
  }
}
