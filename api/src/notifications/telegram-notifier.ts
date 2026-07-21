import { Injectable, Logger } from '@nestjs/common';

/**
 * Telegram doc §1: "notification pipeline... +Telegram DM as a channel."
 * Real delivery needs a live bot (Stage 8). Stubbed behind this interface
 * for the same one-provider-swap reason as TelegramVerifier/PushNotifier.
 */
export abstract class TelegramNotifier {
  abstract send(
    userId: string,
    templateKey: string,
    params: Record<string, unknown>,
  ): Promise<void>;
}

@Injectable()
export class StubTelegramNotifier extends TelegramNotifier {
  private readonly logger = new Logger(StubTelegramNotifier.name);

  async send(userId: string, templateKey: string): Promise<void> {
    this.logger.log(
      `StubTelegramNotifier: would DM "${templateKey}" to user ${userId} — no live bot until Stage 8`,
    );
    return Promise.resolve();
  }
}
