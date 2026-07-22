import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthMethodType } from '@prisma/client';

const CODE_TTL_MINUTES = 10;
const CODE_LENGTH = 6;

/**
 * Backs the shared identifier→otp flow (app/identifier.tsx, app/otp.tsx)
 * used by signup, login, link, and reset-password for email/mobile.
 * "Sending" the code is a stub (logs it) — no SMS/email delivery infra
 * exists yet, same TODO-stub pattern used elsewhere for push/Telegram.
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** @returns the raw code outside production only, so the dev client can
   *  surface it directly — there's no real delivery channel yet (see the
   *  TODO below), and without this a tester has no way to find the code
   *  short of querying Postgres or reading server logs by hand. */
  async request(
    method: AuthMethodType,
    identifier: string,
  ): Promise<string | undefined> {
    const code = Array.from({ length: CODE_LENGTH }, () =>
      Math.floor(Math.random() * 10),
    ).join('');
    const codeHash = await bcrypt.hash(code, 10);
    const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60_000);

    await this.prisma.otpCode.create({
      data: { method, identifier, codeHash, expiresAt },
    });

    // TODO(Stage 8 / SMS-email infra): replace with a real delivery channel.
    this.logger.log(
      `OTP for ${method}:${identifier} = ${code} (dev stub — not actually sent)`,
    );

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
