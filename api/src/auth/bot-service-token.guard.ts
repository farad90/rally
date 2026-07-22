import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

/**
 * Guards the bot-session bridge (Stage 8 deliverable 2): only the trusted
 * bot service — proven by a shared secret, not any public caller — may
 * exchange a Telegram user id for a real Rally session. Not a general auth
 * mechanism, just enough to let the bot act as its acting Telegram user.
 */
@Injectable()
export class BotServiceTokenGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const configuredToken = this.config.get<string>('BOT_SERVICE_TOKEN');
    if (!configuredToken) {
      throw new ServiceUnavailableException(
        'BOT_SERVICE_TOKEN is not configured on this server',
      );
    }
    const request = context.switchToHttp().getRequest<Request>();
    const presented = request.headers['x-bot-service-token'];
    if (presented !== configuredToken) {
      throw new UnauthorizedException('Invalid bot service token');
    }
    return true;
  }
}
