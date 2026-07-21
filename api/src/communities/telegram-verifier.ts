import { Injectable, Logger } from '@nestjs/common';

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
}
