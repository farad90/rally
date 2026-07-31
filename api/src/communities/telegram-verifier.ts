import { Injectable, Logger } from '@nestjs/common';

export interface GroupInfoResult {
  ok: boolean;
  title?: string;
  error?: string;
}

/**
 * Telegram doc §2.3's membership bridge needs a real `getChatMember` Bot
 * API call, which needs a live bot (Stage 8). Stubbed behind this
 * interface so Stage 8 only has to swap the provider binding in
 * CommunitiesModule (`{ provide: TelegramVerifier, useClass: ... }`) for a
 * real implementation — the controller/service and the endpoint contract
 * never change.
 */
export abstract class TelegramVerifier {
  abstract isMemberOfGroup(
    groupId: string,
    telegramUserId: string,
  ): Promise<boolean>;

  /**
   * Roadmap V2 C1 (Admin Web Panel v1, Phase B) — "membership bridge
   * status" for the admin panel: confirms the bot itself can actually see
   * a configured group (calls the Bot API's `getChat`), independent of any
   * specific user's membership. A group that's linked in Community config
   * but where this fails means the bot was removed/never added — exactly
   * the kind of drift an admin needs surfaced, not silently discovered
   * when the next real post fails.
   */
  abstract getGroupInfo(groupId: string): Promise<GroupInfoResult>;
}

@Injectable()
export class StubTelegramVerifier extends TelegramVerifier {
  private readonly logger = new Logger(StubTelegramVerifier.name);

  async isMemberOfGroup(
    groupId: string,
    telegramUserId: string,
  ): Promise<boolean> {
    this.logger.warn(
      `StubTelegramVerifier: cannot verify telegram user ${telegramUserId} against group ${groupId} — no live bot until Stage 8. Returning false.`,
    );
    return Promise.resolve(false);
  }

  async getGroupInfo(groupId: string): Promise<GroupInfoResult> {
    this.logger.warn(
      `StubTelegramVerifier: cannot check group ${groupId} — no live bot until Stage 8.`,
    );
    return Promise.resolve({
      ok: false,
      error: 'No live bot configured (stub verifier)',
    });
  }
}
