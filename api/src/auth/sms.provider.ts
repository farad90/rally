import { Injectable, Logger } from '@nestjs/common';

/**
 * Roadmap V2 A12/1.1 — real SMS delivery for OTP codes (Twilio, per the
 * founder's Phase 0 vendor decision). Same interface-plus-real-
 * implementation DI pattern already used for TelegramNotifier/PushNotifier
 * — a future provider swap only means changing this one binding.
 */
export abstract class SmsProvider {
  abstract send(toPhoneNumber: string, body: string): Promise<void>;
}

const TWILIO_API_BASE = 'https://api.twilio.com/2010-04-01';

@Injectable()
export class TwilioSmsProvider extends SmsProvider {
  private readonly logger = new Logger(TwilioSmsProvider.name);

  /**
   * Talks to Twilio's plain REST API directly (Basic Auth + a form-
   * encoded POST) rather than the `twilio` npm package — that package
   * bundles client classes for Twilio's entire product surface (Voice,
   * Video, Sync, TaskRouter, Studio, Verify, etc.), 16.5MB unpacked, for
   * what this codebase only ever needs as one `Messages` POST. Mirrors
   * this codebase's own established pattern for external HTTP APIs
   * (`RealTelegramVerifier`'s calls to the Telegram Bot API; this file's
   * own sibling `RealPushNotifier`, which dropped `expo-server-sdk` for
   * the identical reason).
   *
   * Deliberately a graceful no-op (logged, not thrown) when Twilio isn't
   * configured — mirrors RealTelegramNotifier's own "nowhere to deliver to"
   * no-op convention, so local dev/CI/staging without real Twilio
   * credentials keep working exactly like before this task (OtpService's
   * own dev-code-echo path still surfaces the code outside production).
   * A real, configured send that Twilio itself rejects (bad number,
   * account suspended, etc.) DOES throw — that's a genuine delivery
   * failure the caller needs to know about, not a silent no-op.
   */
  async send(toPhoneNumber: string, body: string): Promise<void> {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_FROM_NUMBER;
    if (!accountSid || !authToken || !from) {
      this.logger.warn(
        `TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN/TWILIO_FROM_NUMBER not configured — SMS to ${toPhoneNumber} was not sent (dev/staging no-op)`,
      );
      return;
    }

    const res = await fetch(
      `${TWILIO_API_BASE}/Accounts/${accountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ To: toPhoneNumber, From: from, Body: body }),
      },
    );

    if (!res.ok) {
      // Twilio's own error body shape: { code, message, more_info, status }.
      // Included in the thrown error so a caller/log sees the real reason
      // (bad number, suspended account, etc.), not just an opaque status.
      const detail = await res.text().catch(() => '');
      throw new Error(`Twilio SMS send failed (${res.status}): ${detail}`);
    }
  }
}
