import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { NewsService } from './news.service';
import { CreateNewsDto } from './dto/create-news.dto';

@UseGuards(JwtAuthGuard)
@Controller()
export class NewsController {
  constructor(private readonly news: NewsService) {}

  @Post('news')
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateNewsDto) {
    return this.news.create(user.userId, dto);
  }
}
