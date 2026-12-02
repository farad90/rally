import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthMethod, AuthMethodType, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { canonicalIdentifier } from '../common/phone';
import { OtpService } from './otp.service';
import { SessionService, TokenPair } from './session.service';
import { TelegramAuthService } from './telegram-auth.service';
import { EmailProvider } from './email.provider';
import {
  generateUniqueUsername,
  getCalendarForLocale,
  initialsFor,
  toneFor,
} from '../common/user-derived';
import { toSessionUser, SessionUserDto } from '../users/session-user.mapper';
import { SignupDto } from './dto/signup.dto';
import { LoginDto } from './dto/login.dto';
import { LinkDto } from './dto/link.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

export interface AuthResult {
  user: SessionUserDto;
  tokens: TokenPair;
}

function defaultNotifications() {
  return {
    challenges: true,
    messages: true,
    competitions: true,
    community: true,
  };
}

const LOGIN_RATE_LIMIT_MAX_ATTEMPTS = 5;
const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60_000;

@Injectable()
export class AuthService {
  // In-memory per-identifier login throttle (email/mobile only — small,
  // real safeguard against password brute-forcing; not distributed-safe,
  // which is fine for the current single-instance dev-stage deployment).
  private readonly loginAttempts = new Map<
    string,
    { count: number; windowStart: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly otp: OtpService,
    private readonly sessions: SessionService,
    private readonly telegram: TelegramAuthService,
    private readonly email: EmailProvider,
  ) {}

  /**
   * Item 12 — a real welcome email, sent right after a real email-method
   * signup completes. Best-effort and fire-and-forget, same convention as
   * every other vendor send in this codebase (OtpService.request): a
   * misconfigured/down SMTP provider must never fail the signup itself,
   * the account is already created by the time this runs.
   */
  private sendWelcomeEmail(toEmail: string, name: string): void {
    const subject = 'Welcome to Rally!';
    const body = `Hi ${name},\n\nWelcome to Rally — your global home for racket sports. Your account is ready: join a community, find your first opponent, and climb the ladder.\n\nSee you on the court,\nThe Rally team`;
    this.email.send(toEmail, subject, body).catch(() => {
      // Best-effort — a failed welcome email must never surface as a
      // signup error; EmailProvider already logs its own failures.
    });
  }

  private checkLoginRateLimit(key: string): void {
    const entry = this.loginAttempts.get(key);
    if (!entry) return;
    const withinWindow =
      Date.now() - entry.windowStart < LOGIN_RATE_LIMIT_WINDOW_MS;
    if (withinWindow && entry.count >= LOGIN_RATE_LIMIT_MAX_ATTEMPTS) {
      throw new HttpException(
        'Too many login attempts — try again later',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private recordLoginFailure(key: string): void {
    const now = Date.now();
    const entry = this.loginAttempts.get(key);
    if (!entry || now - entry.windowStart >= LOGIN_RATE_LIMIT_WINDOW_MS) {
      this.loginAttempts.set(key, { count: 1, windowStart: now });
    } else {
      entry.count += 1;
    }
  }

  private clearLoginAttempts(key: string): void {
    this.loginAttempts.delete(key);
  }

  private async withAuthMethods(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { authMethods: true },
    });
  }

  /**
   * Phase 2 — Delete Account Flow behavioral decision (documented in
   * CLAUDE.md's Phase 2 section): a successful login by a `deactivated`
   * account auto-reactivates it to `active` — the common product pattern
   * (deactivate = "log out until you log back in"). A `pending_deletion`
   * account is deliberately left untouched here — cancelling a scheduled
   * deletion is a real decision the FE gates behind Settings ->
   * POST /account/cancel-deletion, not an implicit side effect of typing
   * a password. Called at every successful login, not from
   * withAuthMethods() itself (which link()/etc. also use, where this
   * reactivation semantic would be wrong).
   */
  private async reactivateIfDeactivated(
    user: User & { authMethods: AuthMethod[] },
  ): Promise<User & { authMethods: AuthMethod[] }> {
    if (user.accountStatus !== 'deactivated') return user;
    return this.prisma.user.update({
      where: { id: user.id },
      data: { accountStatus: 'active', deactivatedAt: null },
      include: { authMethods: true },
    });
  }

  /** Canonical form first, then the raw value — mobile rows written before
   *  numbers were normalized must keep resolving. */
  private async findAuthMethod(
    type: AuthMethodType,
    identifier: string,
  ): Promise<AuthMethod | null> {
    const canonical = canonicalIdentifier(type, identifier);
    const found = await this.prisma.authMethod.findUnique({
      where: { type_identifier: { type, identifier: canonical } },
    });
    if (found || canonical === identifier) return found;
    return this.prisma.authMethod.findUnique({
      where: { type_identifier: { type, identifier } },
    });
  }

  private async assertIdentifierFree(type: AuthMethodType, identifier: string) {
    const existing = await this.findAuthMethod(type, identifier);
    if (existing)
      throw new ConflictException(
        `${type} identifier already registered — log in instead`,
      );
  }

  /** Validates a client-supplied signup username is actually free, then
   *  returns it unchanged (DTO already lowercased it). */
  private async assertUsernameFree(username: string): Promise<string> {
    const existing = await this.prisma.user.findUnique({
      where: { username },
    });
    if (existing) throw new ConflictException('username already taken');
    return username;
  }

  /** Email-first login also accepts a username in place of the email
   *  address (Rally UX flow redesign: "Login: Email یا Username + Password").
   *  Only kicks in for method:'email' identifiers with no '@' — mobile and
   *  telegram login are unaffected. Resolves to whichever of the user's own
   *  password-bearing AuthMethod rows to check the password against
   *  (preferring 'email' alphabetically, since that's the only method the
   *  current signup flow ever creates with a password). */
  private async resolveLoginAuthMethod(
    method: AuthMethodType,
    identifier: string,
  ): Promise<AuthMethod | null> {
    if (method === 'email' && !identifier.includes('@')) {
      const user = await this.prisma.user.findUnique({
        where: { username: identifier.toLowerCase() },
      });
      if (!user) return null;
      return this.prisma.authMethod.findFirst({
        where: { userId: user.id, passwordHash: { not: null } },
        orderBy: { type: 'asc' },
      });
    }
    return this.findAuthMethod(method, identifier);
  }

  async requestOtp(
    method: 'email' | 'mobile',
    identifier: string,
    requireExistingAccount?: boolean,
  ): Promise<{ devCode?: string }> {
    if (requireExistingAccount) {
      const authMethod = await this.findAuthMethod(method, identifier);
      if (!authMethod)
        throw new NotFoundException(
          'No account found for this identifier — sign up first',
        );
    }
    const devCode = await this.otp.request(
      method,
      canonicalIdentifier(method, identifier),
    );
    return { devCode };
  }

  /** Item 11 — the real early-verification check the OTP-entry screen
   *  calls, distinct from the consuming check signup/link/reset-password
   *  still do on their own final submit. See OtpService.verifyAndExtend. */
  async verifyOtp(
    method: 'email' | 'mobile',
    identifier: string,
    code: string,
  ): Promise<void> {
    await this.otp.verifyAndExtend(
      method,
      canonicalIdentifier(method, identifier),
      code,
    );
  }

  async signup(dto: SignupDto): Promise<AuthResult> {
    const locale = dto.locale ?? 'en';

    if (dto.method === 'telegram') {
      if (!dto.initData)
        throw new BadRequestException(
          'initData is required for Telegram signup',
        );
      const identity = this.telegram.verifyInitData(dto.initData);
      await this.assertIdentifierFree('telegram', identity.telegramId);

      const avatarUrl = this.telegram.resolveAvatarUrl(identity);
      const username = await generateUniqueUsername(this.prisma, identity.name);
      const user = await this.prisma.user.create({
        data: {
          name: identity.name,
          username,
          initials: initialsFor(identity.name),
          tone: toneFor(identity.telegramId),
          avatarSource: avatarUrl ? 'telegram' : 'initials',
          avatarUrl: avatarUrl,
          locale,
          calendarSystem: getCalendarForLocale(locale),
          notifications: defaultNotifications(),
          authMethods: {
            create: {
              type: 'telegram',
              identifier: identity.telegramId,
              verifiedAt: new Date(),
            },
          },
        },
        include: { authMethods: true },
      });
      return this.buildResult(user);
    }

    if (!dto.name) throw new BadRequestException('name is required');
    if (!dto.code) throw new BadRequestException('code is required');

    if (dto.method === 'email') {
      if (!dto.email || !dto.password)
        throw new BadRequestException('email and password are required');
      await this.otp.verify('email', dto.email, dto.code);
      await this.assertIdentifierFree('email', dto.email);

      const passwordHash = await bcrypt.hash(dto.password, 10);
      const username = dto.username
        ? await this.assertUsernameFree(dto.username)
        : await generateUniqueUsername(this.prisma, dto.name);
      const user = await this.prisma.user.create({
        data: {
          name: dto.name,
          username,
          initials: initialsFor(dto.name),
          tone: toneFor(dto.email),
          avatarSource: 'initials',
          locale,
          calendarSystem: getCalendarForLocale(locale),
          notifications: defaultNotifications(),
          authMethods: {
            create: {
              type: 'email',
              identifier: dto.email,
              verifiedAt: new Date(),
              passwordHash,
            },
          },
        },
        include: { authMethods: true },
      });
      this.sendWelcomeEmail(dto.email, dto.name);
      return this.buildResult(user);
    }

    // mobile
    if (!dto.mobile || !dto.password)
      throw new BadRequestException('mobile and password are required');
    const mobile = canonicalIdentifier('mobile', dto.mobile);
    await this.otp.verify('mobile', mobile, dto.code);
    await this.assertIdentifierFree('mobile', dto.mobile);

    const mobilePasswordHash = await bcrypt.hash(dto.password, 10);
    const mobileUsername = await generateUniqueUsername(this.prisma, dto.name);
    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        username: mobileUsername,
        initials: initialsFor(dto.name),
        tone: toneFor(mobile),
        avatarSource: 'initials',
        locale,
        calendarSystem: getCalendarForLocale(locale),
        notifications: defaultNotifications(),
        authMethods: {
          create: {
            type: 'mobile',
            identifier: mobile,
            verifiedAt: new Date(),
            passwordHash: mobilePasswordHash,
          },
        },
      },
      include: { authMethods: true },
    });
    return this.buildResult(user);
  }

  /**
   * Deviation from the mock's convenience behavior (documented in
   * BACKEND-PROGRESS.md): the mock's mockLogin() treats any never-seen
   * identifier as a fresh signup. A real backend must not silently create
   * accounts on login — an unrecognized identifier is a 404, not an
   * account-creation trigger (that's what /auth/signup is for).
   *
   * Password is the everyday credential for email/mobile — OTP-code login
   * has been fully replaced (OTP now only backs signup verification and
   * password recovery). Telegram is unaffected.
   */
  async login(dto: LoginDto): Promise<AuthResult> {
    if (dto.method === 'telegram') {
      if (!dto.initData)
        throw new BadRequestException(
          'initData is required for Telegram login',
        );
      const identity = this.telegram.verifyInitData(dto.initData);
      const authMethod = await this.prisma.authMethod.findUnique({
        where: {
          type_identifier: {
            type: 'telegram',
            identifier: identity.telegramId,
          },
        },
      });
      if (!authMethod)
        throw new NotFoundException(
          'No account linked to this Telegram identity — sign up first',
        );
      const user = await this.reactivateIfDeactivated(
        await this.withAuthMethods(authMethod.userId),
      );
      return this.buildResult(user);
    }

    if (!dto.identifier || !dto.password)
      throw new BadRequestException('identifier and password are required');

    const rateLimitKey = `${dto.method}:${dto.identifier.toLowerCase()}`;
    this.checkLoginRateLimit(rateLimitKey);

    const authMethod = await this.resolveLoginAuthMethod(
      dto.method,
      dto.identifier,
    );
    if (!authMethod) {
      this.recordLoginFailure(rateLimitKey);
      throw new NotFoundException(
        'No account found for this identifier — sign up first',
      );
    }

    const passwordOk =
      !!authMethod.passwordHash &&
      (await bcrypt.compare(dto.password, authMethod.passwordHash));
    if (!passwordOk) {
      this.recordLoginFailure(rateLimitKey);
      throw new UnauthorizedException('Incorrect password');
    }
    this.clearLoginAttempts(rateLimitKey);

    const user = await this.reactivateIfDeactivated(
      await this.withAuthMethods(authMethod.userId),
    );
    return this.buildResult(user);
  }

  async link(userId: string, dto: LinkDto): Promise<SessionUserDto> {
    const user = await this.withAuthMethods(userId);

    if (dto.type === 'telegram') {
      if (!dto.initData)
        throw new BadRequestException('initData is required to link Telegram');
      const identity = this.telegram.verifyInitData(dto.initData);
      await this.assertIdentifierFree('telegram', identity.telegramId);

      const avatarUrl = this.telegram.resolveAvatarUrl(identity);
      const applyAvatar = user.avatarSource === 'initials' && avatarUrl;

      await this.prisma.authMethod.create({
        data: {
          userId,
          type: 'telegram',
          identifier: identity.telegramId,
          verifiedAt: new Date(),
        },
      });
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: applyAvatar ? { avatarSource: 'telegram', avatarUrl } : {},
        include: { authMethods: true },
      });
      return toSessionUser(updated);
    }

    if (!dto.identifier || !dto.code)
      throw new BadRequestException('identifier and code are required');
    const identifier = canonicalIdentifier(dto.type, dto.identifier);
    await this.otp.verify(dto.type, identifier, dto.code);
    await this.assertIdentifierFree(dto.type, dto.identifier);

    await this.prisma.authMethod.create({
      data: {
        userId,
        type: dto.type,
        identifier,
        verifiedAt: new Date(),
      },
    });
    const updated = await this.withAuthMethods(userId);
    return toSessionUser(updated);
  }

  async unlink(userId: string, type: AuthMethodType): Promise<boolean> {
    const user = await this.withAuthMethods(userId);
    if (user.authMethods.length <= 1) return false; // at least one must remain linked
    const method = user.authMethods.find((m) => m.type === type);
    if (!method) return false;
    await this.prisma.authMethod.delete({ where: { id: method.id } });
    return true;
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    // Password lives on the AuthMethod row itself (email or mobile, never
    // telegram) — reset it directly on whichever method the identifier
    // belongs to, rather than requiring a linked email method.
    const asMobile = canonicalIdentifier('mobile', dto.identifier);
    const authMethod = await this.prisma.authMethod.findFirst({
      where: {
        identifier: { in: [...new Set([dto.identifier, asMobile])] },
        type: { in: ['email', 'mobile'] },
      },
    });
    if (!authMethod)
      throw new NotFoundException('No account found for this identifier');
    await this.otp.verify(
      authMethod.type,
      canonicalIdentifier(authMethod.type, dto.identifier),
      dto.code,
    );

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.authMethod.update({
      where: { id: authMethod.id },
      data: { passwordHash },
    });
  }

  async logout(refreshToken: string): Promise<void> {
    await this.sessions.revoke(refreshToken);
  }

  async refreshTokens(refreshToken: string): Promise<TokenPair> {
    const result = await this.sessions.refresh(refreshToken);
    return {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    };
  }

  private async buildResult(
    user: User & { authMethods: AuthMethod[] },
  ): Promise<AuthResult> {
    const tokens = await this.sessions.issue(user.id);
    return { user: toSessionUser(user), tokens };
  }
}
