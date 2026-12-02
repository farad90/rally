import { Injectable, Logger } from '@nestjs/common';

/**
 * Roadmap V2 A12/1.1 — real SMS delivery for OTP codes. Originally
 * Twilio, switched to Kavenegar (an Iranian SMS gateway) after
 * discovering Twilio stopped all SMS delivery to Iranian numbers in
 * March 2025 (sanctions-related, not something Geo Permissions or any
 * app-level config can override) — see the founder's own vendor
 * decision. Same interface-plus-real-implementation DI pattern already
 * used for TelegramNotifier/PushNotifier — a future provider swap only
 * means changing this one binding.
 *
 * `code` (the raw OTP digits), not a pre-composed message body: unlike
 * Twilio's free-text send, Kavenegar's recommended OTP endpoint
 * (`verify/lookup`) renders the actual SMS text server-side from a
 * pre-approved template the account owner configures in their Kavenegar
 * dashboard — required by Iranian carrier regulations for reliable OTP
 * deliverability, not something this API lets a caller bypass with an
 * arbitrary message string.
 */
export abstract class SmsProvider {
  abstract send(toPhoneNumber: string, code: string): Promise<void>;
}

const KAVENEGAR_API_BASE = 'https://api.kavenegar.com/v1';

@Injectable()
export class KavenegarSmsProvider extends SmsProvider {
  private readonly logger = new Logger(KavenegarSmsProvider.name);

  /**
   * Talks to Kavenegar's plain REST API directly via fetch, matching
   * this codebase's established pattern for external HTTP APIs
   * (`RealTelegramVerifier`, `RealPushNotifier`, this file's own prior
   * Twilio rewrite).
   *
   * Deliberately a graceful no-op (logged, not thrown) when Kavenegar
   * isn't configured — mirrors RealTelegramNotifier's own "nowhere to
   * deliver to" no-op convention, so local dev/CI/staging without real
   * credentials keep working exactly as before this task (OtpService's
   * own dev-code-echo path still surfaces the code outside production).
   * A real, configured send Kavenegar itself rejects DOES throw — that's
   * a genuine delivery failure the caller needs to know about.
   *
   * Kavenegar's own documented quirk: API-level errors are still
   * returned with HTTP 200 (only a transport failure or an invalid
   * API key/URL produces a non-2xx) — the real success/failure signal
   * lives in the JSON body's `return.status` (200 = success). Both are
   * checked; relying on `res.ok` alone would silently swallow a real
   * Kavenegar-side rejection (bad template name, unverified sender, an
   * account balance issue, etc.).
   */
  async send(toPhoneNumber: string, code: string): Promise<void> {
    const apiKey = process.env.KAVENEGAR_API_KEY;
    const template = process.env.KAVENEGAR_OTP_TEMPLATE;
    if (!apiKey || !template) {
      this.logger.warn(
        `KAVENEGAR_API_KEY/KAVENEGAR_OTP_TEMPLATE not configured — SMS to ${toPhoneNumber} was not sent (dev/staging no-op)`,
      );
      return;
    }

    const res = await fetch(
      `${KAVENEGAR_API_BASE}/${apiKey}/verify/lookup.json`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          // Identifiers are stored as +98...; Kavenegar's documented form is 09...
          receptor: toPhoneNumber.replace(/^\+98/, '0'),
          token: code,
          template,
        }),
      },
    );

    type KavenegarResponse = { return?: { status?: number; message?: string } };
    const json = (await res
      .json()
      .catch(() => null)) as KavenegarResponse | null;
    const apiStatus = json?.return?.status;

    if (!res.ok || apiStatus !== 200) {
      throw new Error(
        `Kavenegar SMS send failed (HTTP ${res.status}, API status ${apiStatus}): ${json?.return?.message ?? 'unknown error'}`,
      );
    }
  }
}
