import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthMethodType } from '@prisma/client';
import { SmsProvider } from './sms.provider';
import { EmailProvider } from './email.provider';

const CODE_TTL_MINUTES = 10;
const CODE_LENGTH = 6;

/**
 * Backs the shared identifier→otp flow (app/identifier.tsx, app/otp.tsx)
 * used by signup, login, link, and reset-password for email/mobile.
 * Roadmap V2 A12/1.1 — delivery is now real (Kavenegar for mobile, Liara
 * SMTP for email — see SmsProvider/EmailProvider; switched from the
 * originally-planned Twilio+SendGrid after confirming both are blocked
 * for Iranian numbers/developers by sanctions), not the old log-only
 * stub. Both providers no-op (logged, not thrown) when their own vendor
 * credentials aren't configured, so local dev/CI keep working unchanged;
 * a real, configured send the vendor itself rejects DOES throw here.
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsProvider,
    private readonly email: EmailProvider,
  ) {}

  /** @returns the raw code outside production only, so a tester/QA account
   *  can surface it directly without needing real delivery — real delivery
   *  is attempted either way, this is purely a convenience escape hatch. */
  async request(
    method: AuthMethodType,
    identifier: string,
  ): Promise<string | undefined> {
    const code = Array.from({ length: CODE_LENGTH }, () =>
      Math.floor(Math.random() * 10),
    ).join('');
    const codeHash = await bcrypt.hash(code, 10);
    const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60_000);

    // The code is persisted BEFORE attempting delivery — a delivery
    // failure must never leave a validly-requested code impossible to
    // verify against (e.g. a support agent reading it from the DB, or a
    // retry that reuses the same code) — delivery is a side effect of a
    // real, already-recorded request, not a precondition for it.
    await this.prisma.otpCode.create({
      data: { method, identifier, codeHash, expiresAt },
    });

    if (method === 'mobile') {
      // Kavenegar's OTP endpoint renders the message from a pre-approved
      // template server-side (see SmsProvider's own doc comment) — it
      // takes the raw code, not a composed message string.
      await this.sms.send(identifier, code);
    } else if (method === 'email') {
      const body = `Your Rally verification code is ${code}. It expires in ${CODE_TTL_MINUTES} minutes.`;
      await this.email.send(identifier, 'Your Rally verification code', body);
    }

    this.logger.log(`OTP requested for ${method}:${identifier}`);

    return process.env.NODE_ENV === 'production' ? undefined : code;
  }

  /** @throws UnauthorizedException if the code is wrong, expired, or already used. */
  async verify(
    method: AuthMethodType,
    identifier: string,
    code: string,
  ): Promise<void> {
    const candidate = await this.prisma.otpCode.findFirst({
      where: {
        method,
        identifier,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!candidate)
      throw new UnauthorizedException(
        'No active code for this identifier — request a new one',
      );

    const matches = await bcrypt.compare(code, candidate.codeHash);
    if (!matches) throw new UnauthorizedException('Incorrect code');

    await this.prisma.otpCode.update({
      where: { id: candidate.id },
      data: { consumedAt: new Date() },
    });
  }
}
