import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TelegramVerifier } from './telegram-verifier';

interface GetChatMemberResponse {
  ok: boolean;
  description?: string;
  result?: {
    status: 'creator' | 'administrator' | 'member' | 'restricted' | 'left' | 'kicked';
    is_member?: boolean;
  };
}

const ALWAYS_MEMBER_STATUSES = new Set(['creator', 'administrator', 'member']);

/**
 * Telegram doc §2.3's membership bridge, for real: calls the Bot API's
 * `getChatMember` directly. Requires the SAME `TELEGRAM_BOT_TOKEN` the bot
 * service itself uses (the bot must actually be a member of the group to
 * query it) — two processes, one token, per BOT-PROGRESS.md.
 *
 * Never throws on ambiguous/failed lookups (bad token, bot not in the
 * group, unknown chat/user id) — every failure mode resolves to `false`,
 * matching StubTelegramVerifier's safe-by-default posture. Granting
 * membership is a one-way door (v2.3: it overrides joinPolicy entirely,
 * including invite-only), so an uncertain answer must never be "yes".
 */
@Injectable()
export class RealTelegramVerifier extends TelegramVerifier {
  private readonly logger = new Logger(RealTelegramVerifier.name);

  constructor(private readonly config: ConfigService) {
    super();
  }

  async isMemberOfGroup(
    groupId: string,
    telegramUserId: string,
  ): Promise<boolean> {
    const token = this.config.getOrThrow<string>('TELEGRAM_BOT_TOKEN');
    const url = new URL(`https://api.telegram.org/bot${token}/getChatMember`);
    url.searchParams.set('chat_id', groupId);
    url.searchParams.set('user_id', telegramUserId);

    let data: GetChatMemberResponse;
    try {
      const res = await fetch(url);
      data = (await res.json()) as GetChatMemberResponse;
    } catch (err) {
      this.logger.warn(
        `getChatMember request failed for group ${groupId} / user ${telegramUserId}: ${String(err)}`,
      );
      return false;
    }

    if (!data.ok || !data.result) {
      this.logger.warn(
        `getChatMember returned not-ok for group ${groupId} / user ${telegramUserId}: ${data.description ?? 'unknown error'}`,
      );
      return false;
    }

    const { status, is_member } = data.result;
    if (ALWAYS_MEMBER_STATUSES.has(status)) return true;
    if (status === 'restricted') return is_member === true;
    return false; // left | kicked
  }
}
