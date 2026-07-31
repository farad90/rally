import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { timingSafeEqual } from 'crypto';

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
    // A10 (Roadmap V2) — a plain `!==` string compare leaks a timing
    // side-channel (early-exits on the first mismatched byte, so a
    // correct-prefix guess measurably takes longer). `timingSafeEqual`
    // throws on a length mismatch, so the length check must short-circuit
    // it first — that alone doesn't reintroduce a timing leak, since
    // knowing the token's exact length isn't meaningfully exploitable for
    // a random shared secret.
    const presentedStr = typeof presented === 'string' ? presented : '';
    const presentedBuf = Buffer.from(presentedStr);
    const configuredBuf = Buffer.from(configuredToken);
    const isValid =
      presentedBuf.length === configuredBuf.length &&
      timingSafeEqual(presentedBuf, configuredBuf);
    if (!isValid) {
      throw new UnauthorizedException('Invalid bot service token');
    }
    return true;
  }
}
