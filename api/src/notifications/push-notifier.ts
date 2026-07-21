import { Injectable, Logger } from '@nestjs/common';

/**
 * Real push delivery (APNs/FCM) is infra work, not built this stage — see
 * BACKEND-PROGRESS.md. Stubbed behind this interface so wiring a real
 * provider later only means swapping the provider binding in
 * NotificationsModule, same pattern as TelegramVerifier (Phase 4).
 */
export abstract class PushNotifier {
  abstract send(
    userId: string,
    templateKey: string,
    params: Record<string, unknown>,
  ): Promise<void>;
}

@Injectable()
export class StubPushNotifier extends PushNotifier {
  private readonly logger = new Logger(StubPushNotifier.name);

  async send(userId: string, templateKey: string): Promise<void> {
    this.logger.log(
      `StubPushNotifier: would push "${templateKey}" to user ${userId} — no APNs/FCM wiring yet (TODO infra)`,
    );
    return Promise.resolve();
  }
}
