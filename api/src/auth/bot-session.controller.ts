import {
  Body,
  Controller,
  NotFoundException,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SessionService } from './session.service';
import { BotServiceTokenGuard } from './bot-service-token.guard';
import { BotSessionDto } from './dto/bot-session.dto';
import { toSessionUser } from '../users/session-user.mapper';

/**
 * Stage 8 deliverable 2 — the bot is a thin client of the Rally API, same
 * principle as the mobile app: it never reimplements business logic, it
 * calls real endpoints as the acting user. A Telegram Bot API update's
 * `ctx.from.id` is already authentic (grammY/Telegram guarantee it — the
 * bot's long-polling/webhook channel is itself secured by the bot token),
 * so unlike the Mini App's `initData` there is no separate per-request
 * signature to verify here. What's missing is a bridge from "this Telegram
 * user id" to "a real Rally JWT" — gated by BotServiceTokenGuard so only
 * the trusted bot process (not any public caller) can mint one.
 */
@UseGuards(BotServiceTokenGuard)
@Controller('auth/telegram')
export class BotSessionController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  @Post('bot-session')
  async exchange(@Body() dto: BotSessionDto) {
    const authMethod = await this.prisma.authMethod.findUnique({
      where: {
        type_identifier: { type: 'telegram', identifier: dto.telegramUserId },
      },
      include: { user: { include: { authMethods: true } } },
    });
    if (!authMethod) {
      throw new NotFoundException(
        'No Rally account is linked to this Telegram user',
      );
    }
    const tokens = await this.sessions.issue(authMethod.userId);
    return { user: toSessionUser(authMethod.user), tokens };
  }
}
