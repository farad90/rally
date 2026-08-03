import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { renderPushNotification } from './push-notification-templates';

/**
 * Real push delivery (Expo Push service, per the founder's Phase 0
 * vendor decision — A12/1.2). Stubbed behind this interface so wiring a
 * real provider later only means swapping the provider binding, same
 * pattern as TelegramVerifier (Phase 4).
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

const EXPO_PUSH_API_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_PUSH_TOKEN_PATTERN = /^Expo(nent)?PushToken\[.+\]$/;
// Expo's own documented per-request limit.
const EXPO_PUSH_BATCH_SIZE = 100;

function isExpoPushToken(token: string): boolean {
  return EXPO_PUSH_TOKEN_PATTERN.test(token);
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}

/**
 * Roadmap V2 A12/1.2 — real push delivery, talking directly to Expo's
 * plain HTTP push API rather than the `expo-server-sdk` package: that
 * package ships ESM-only (`"type": "module"`, no CJS entry point), which
 * is incompatible with this project's `nodenext`/CommonJS build output —
 * `require('expo-server-sdk')` would throw `ERR_REQUIRE_ESM` at runtime
 * (caught here via a real Jest run, not assumed). A plain `fetch` call
 * mirrors this codebase's own existing precedent for external HTTP APIs
 * (`RealTelegramVerifier`'s calls to the Telegram Bot API) rather than
 * adding a second dependency-interop problem to work around.
 *
 * A no-op, not an error, for a user with zero registered devices (mirrors
 * RealTelegramNotifier's own "nowhere to deliver to" convention) — most
 * users won't have granted push permission yet. Delivery is fire-and-
 * forget from the caller's perspective (a transport failure is logged,
 * never thrown, matching every other notification channel's own
 * "delivery is a side effect, never a precondition" convention); Expo's
 * own receipt/error-polling model is intentionally not implemented here —
 * a genuinely separate, larger task if per-device delivery-failure
 * cleanup is ever wanted.
 */
@Injectable()
export class RealPushNotifier extends PushNotifier {
  private readonly logger = new Logger(RealPushNotifier.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  // Trailing `params` (from the abstract PushNotifier.send signature) is
  // never read — Expo push bodies are fully determined by templateKey/
  // locale (renderPushNotification below) — and, same as
  // StubPushNotifier's own send() right above, TypeScript allows a
  // concrete override to simply omit an unused trailing parameter rather
  // than keep a dead, underscore-prefixed one around.
  async send(userId: string, templateKey: string): Promise<void> {
    const [tokens, user] = await Promise.all([
      this.prisma.pushToken.findMany({ where: { userId } }),
      this.prisma.user.findUnique({ where: { id: userId } }),
    ]);
    if (tokens.length === 0 || !user) {
      this.logger.debug(
        `No registered push token(s) for user ${userId} — skipping "${templateKey}"`,
      );
      return;
    }

    const validTokens = tokens.map((t) => t.token).filter(isExpoPushToken);
    if (validTokens.length === 0) {
      this.logger.warn(
        `User ${userId} has ${tokens.length} registered token(s), none valid Expo push tokens — skipping "${templateKey}"`,
      );
      return;
    }

    const { title, body } = renderPushNotification(templateKey, user.locale);
    const messages = validTokens.map((to) => ({
      to,
      title,
      body,
      sound: 'default' as const,
    }));

    for (const batch of chunk(messages, EXPO_PUSH_BATCH_SIZE)) {
      try {
        const res = await fetch(EXPO_PUSH_API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(batch),
        });
        if (!res.ok) {
          this.logger.error(
            `Expo push API returned ${res.status} for "${templateKey}" to user ${userId}`,
          );
        }
      } catch (err) {
        // A transport-level failure (Expo's API itself unreachable, etc.)
        // — logged, not thrown, so one failed push channel never blocks
        // whatever business action triggered the notification.
        this.logger.error(
          `Failed to send push notification batch for "${templateKey}" to user ${userId} — ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }
}
