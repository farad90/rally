import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';

/**
 * Roadmap V2 A12/1.1 — real email delivery for OTP codes. Originally
 * SendGrid, switched to Liara's SMTP email service after the same
 * sanctions-driven pivot that moved SMS from Twilio to Kavenegar (see
 * sms.provider.ts's own doc comment) — SendGrid (Twilio-owned) is also
 * blocked for Iranian developers/recipients. Liara's email product is
 * plain SMTP (ports 587/465), not an HTTP API, so unlike every other
 * vendor integration in this codebase (which talks directly to a REST
 * API via fetch) this one genuinely needs a real SMTP client — nodemailer
 * is the standard, dependency-free choice for that, not a REST-avoidance
 * violation of this codebase's own "fetch over heavy SDK" convention.
 */
export abstract class EmailProvider {
  abstract send(toEmail: string, subject: string, text: string): Promise<void>;
}

@Injectable()
export class SmtpEmailProvider extends EmailProvider {
  private readonly logger = new Logger(SmtpEmailProvider.name);
  private readonly configured: boolean;
  private readonly transporter: Transporter | null;

  constructor() {
    super();
    const host = process.env.SMTP_HOST;
    const port = process.env.SMTP_PORT;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    this.configured = !!host && !!port && !!user && !!pass;

    this.transporter = this.configured
      ? nodemailer.createTransport({
          host,
          port: Number(port),
          // 465 is implicit TLS; 587 (Liara's other documented port) is
          // STARTTLS — nodemailer's own `secure` flag only controls which
          // of those two handshakes it performs, both are still encrypted.
          secure: Number(port) === 465,
          auth: { user, pass },
        })
      : null;
  }

  /**
   * Same graceful-no-op-when-unconfigured convention as KavenegarSmsProvider
   * — local dev/CI/staging without a real SMTP account keep working exactly
   * as before this task. A real, configured send the SMTP server itself
   * rejects (bad address, auth failure, etc.) DOES throw.
   */
  async send(toEmail: string, subject: string, text: string): Promise<void> {
    const from = process.env.SMTP_FROM_EMAIL;
    if (!this.configured || !this.transporter || !from) {
      this.logger.warn(
        `SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS/SMTP_FROM_EMAIL not fully configured — email to ${toEmail} was not sent (dev/staging no-op)`,
      );
      return;
    }
    await this.transporter.sendMail({ to: toEmail, from, subject, text });
  }
}
