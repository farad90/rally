import { Injectable, Logger } from '@nestjs/common';
import sgMail from '@sendgrid/mail';

/**
 * Roadmap V2 A12/1.1 — real email delivery for OTP codes (SendGrid, per
 * the founder's Phase 0 vendor decision). Same interface-plus-real-
 * implementation DI pattern already used for TelegramNotifier/PushNotifier.
 */
export abstract class EmailProvider {
  abstract send(toEmail: string, subject: string, text: string): Promise<void>;
}

@Injectable()
export class SendGridEmailProvider extends EmailProvider {
  private readonly logger = new Logger(SendGridEmailProvider.name);
  private readonly configured: boolean;

  constructor() {
    super();
    const apiKey = process.env.SENDGRID_API_KEY;
    this.configured = !!apiKey && !!process.env.SENDGRID_FROM_EMAIL;
    if (apiKey) sgMail.setApiKey(apiKey);
  }

  /**
   * Same graceful-no-op-when-unconfigured convention as TwilioSmsProvider
   * — local dev/CI/staging without a real SendGrid key keep working
   * exactly as before this task. A real, configured send SendGrid itself
   * rejects (bad address, suspended account, etc.) DOES throw.
   */
  async send(toEmail: string, subject: string, text: string): Promise<void> {
    const from = process.env.SENDGRID_FROM_EMAIL;
    if (!this.configured || !from) {
      this.logger.warn(
        `SENDGRID_API_KEY/SENDGRID_FROM_EMAIL not configured — email to ${toEmail} was not sent (dev/staging no-op)`,
      );
      return;
    }
    await sgMail.send({ to: toEmail, from, subject, text });
  }
}
