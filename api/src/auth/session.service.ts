import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface JwtAccessPayload {
  sub: string; // userId
  sid: string; // sessionId
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function ttlToMs(ttl: string): number {
  const match = /^(\d+)([smhd])$/.exec(ttl);
  if (!match) throw new Error(`Invalid TTL string: ${ttl}`);
  const [, amountStr, unit] = match;
  const amount = Number(amountStr);
  const unitMs = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[unit]!;
  return amount * unitMs;
}

/**
 * JWT access + refresh, matching CLAUDE.md's locked stack decision
 * ("Auth: session-based (JWT access + refresh)"). Refresh tokens are opaque
 * high-entropy random strings — a fast SHA-256 lookup hash is adequate for
 * them (unlike passwords/OTP codes, which use bcrypt because their input
 * space is small enough to brute-force offline).
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private accessTtl() {
    return this.config.getOrThrow<string>('JWT_ACCESS_TTL');
  }
  private refreshTtl() {
    return this.config.getOrThrow<string>('JWT_REFRESH_TTL');
  }

  async issue(userId: string): Promise<TokenPair> {
    const refreshToken = randomBytes(48).toString('base64url');
    const session = await this.prisma.session.create({
      data: {
        userId,
        refreshTokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + ttlToMs(this.refreshTtl())),
      },
    });

    const accessToken = await this.jwt.signAsync(
      { sub: userId, sid: session.id } satisfies JwtAccessPayload,
      {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.accessTtl() as unknown as number,
      },
    );

    return { accessToken, refreshToken };
  }

  /** Rotates the refresh token (old one is revoked) and issues a fresh pair. */
  async refresh(refreshToken: string): Promise<TokenPair & { userId: string }> {
    const session = await this.prisma.session.findFirst({
      where: {
        refreshTokenHash: sha256(refreshToken),
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!session)
      throw new UnauthorizedException('Invalid or expired refresh token');

    await this.prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    const pair = await this.issue(session.userId);
    return { ...pair, userId: session.userId };
  }

  async revoke(refreshToken: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { refreshTokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
