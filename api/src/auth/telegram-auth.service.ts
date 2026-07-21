import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';

export interface TelegramInitDataUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

export interface VerifiedTelegramIdentity {
  telegramId: string;
  name: string;
  photoUrl: string | null;
}

/**
 * Real Telegram Web App `initData` verification (Telegram doc §4/§3.1) —
 * the signature algorithm is public and stable, so this is genuinely
 * testable now even with no live bot: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 *
 * Stage 8 supplies the real TELEGRAM_BOT_TOKEN and wires the Mini App to
 * actually send `initData` here — nothing about this verification logic
 * changes when that happens.
 */
@Injectable()
export class TelegramAuthService {
  constructor(private readonly config: ConfigService) {}

  /** @throws UnauthorizedException if the signature is invalid or stale. */
  verifyInitData(
    initData: string,
    maxAgeSeconds = 86400,
  ): VerifiedTelegramIdentity {
    const botToken = this.config.getOrThrow<string>('TELEGRAM_BOT_TOKEN');
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash)
      throw new UnauthorizedException('Missing Telegram initData hash');
    params.delete('hash');

    const dataCheckString = [...params.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join('\n');

    const secretKey = createHmac('sha256', 'WebAppData')
      .update(botToken)
      .digest();
    const computedHash = createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    const a = Buffer.from(computedHash, 'hex');
    const b = Buffer.from(hash, 'hex');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid Telegram initData signature');
    }

    const authDate = Number(params.get('auth_date'));
    if (!authDate || Date.now() / 1000 - authDate > maxAgeSeconds) {
      throw new UnauthorizedException('Telegram initData is stale');
    }

    const userJson = params.get('user');
    if (!userJson)
      throw new UnauthorizedException('Missing Telegram user payload');
    const user = JSON.parse(userJson) as TelegramInitDataUser;

    const name =
      [user.first_name, user.last_name].filter(Boolean).join(' ').trim() ||
      user.username ||
      `tg_${user.id}`;

    return {
      telegramId: String(user.id),
      name,
      photoUrl: user.photo_url ?? null,
    };
  }

  /**
   * Telegram doc §4.1: pull-once default avatar. Real implementation is a
   * Bot API `getUserProfilePhotos()` call + download + store as Rally's own
   * asset — that call needs a live bot (Stage 8). `initData`'s `user.photo_url`
   * is already a usable URL when Telegram includes it, so we pass it through
   * as today's best-effort value rather than hot-linking nothing at all.
   */
  resolveAvatarUrl(identity: VerifiedTelegramIdentity): string | null {
    return identity.photoUrl;
  }
}
