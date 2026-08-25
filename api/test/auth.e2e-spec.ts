import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { createHmac } from 'crypto';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Exercises the full Stage 7 Phase 2 auth flow against a real (local dev)
 * Postgres via docker-compose.yml — signup/login/link/unlink/refresh/
 * Telegram initData, plus the negative cases documented in
 * BACKEND-PROGRESS.md (unknown-identifier login is a 404, not an
 * auto-signup, unlike the frontend mock).
 */
describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const createdEmails: string[] = [];
  const BOT_TOKEN =
    process.env.TELEGRAM_BOT_TOKEN ?? 'dev-placeholder-bot-token';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
    prisma = moduleFixture.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: {
        name: {
          in: [
            'E2E Tester',
            'E2E Telegram User',
            'E2E Mobile Tester',
            'E2E Rate Limited Tester',
            'E2E Reset Tester',
            'E2E OtpVerify Tester',
            'E2E Username Tester',
            'E2E Username Taken Tester',
            'E2E Skip Onboarding Tester',
          ],
        },
      },
    });
    await app.close();
  });

  function server() {
    return app.getHttpServer();
  }

  async function requestOtpAndCapture(
    method: 'email' | 'mobile',
    identifier: string,
  ): Promise<string> {
    const res = await request(server())
      .post('/auth/otp/request')
      .send({ method, identifier })
      .expect(200);
    const captured = (res.body as { devCode?: string }).devCode;
    if (!captured)
      throw new Error(
        'OTP request did not return a devCode (non-production only)',
      );
    return captured;
  }

  function signTelegramInitData(userId: number, firstName: string): string {
    const fields = {
      auth_date: String(Math.floor(Date.now() / 1000)),
      user: JSON.stringify({ id: userId, first_name: firstName }),
    };
    const dataCheckString = Object.entries(fields)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');
    const secretKey = createHmac('sha256', 'WebAppData')
      .update(BOT_TOKEN)
      .digest();
    const hash = createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');
    return new URLSearchParams({ ...fields, hash }).toString();
  }

  const email = `e2e-${Date.now()}@example.com`;
  let accessToken: string;
  let refreshToken: string;

  it('signs up with email (OTP-gated) and returns SessionUser + tokens', async () => {
    const code = await requestOtpAndCapture('email', email);
    const res = await request(server())
      .post('/auth/signup')
      .send({
        method: 'email',
        email,
        name: 'E2E Tester',
        password: 'Secret123!',
        code,
      })
      .expect(201);

    expect(res.body.user).toMatchObject({
      name: 'E2E Tester',
      onboarded: false,
      avatarSource: 'initials',
    });
    expect(res.body.user.authMethods).toEqual([
      expect.objectContaining({ type: 'email', identifier: email }),
    ]);
    expect(res.body.tokens.accessToken).toEqual(expect.any(String));
    accessToken = res.body.tokens.accessToken;
    refreshToken = res.body.tokens.refreshToken;
    createdEmails.push(email);
  });

  it('rejects signup with an already-registered identifier (409)', async () => {
    const code = await requestOtpAndCapture('email', email);
    await request(server())
      .post('/auth/signup')
      .send({
        method: 'email',
        email,
        name: 'E2E Tester',
        password: 'Secret123!',
        code,
      })
      .expect(409);
  });

  it('logs in with the correct password (no OTP involved)', async () => {
    const res = await request(server())
      .post('/auth/login')
      .send({ method: 'email', identifier: email, password: 'Secret123!' })
      .expect(201);
    expect(res.body.user.authMethods[0].identifier).toBe(email);
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('rejects login for an identifier that never signed up (404, not auto-signup)', async () => {
    const neverSeen = `nope-${Date.now()}@example.com`;
    await request(server())
      .post('/auth/login')
      .send({ method: 'email', identifier: neverSeen, password: 'whatever1' })
      .expect(404);
  });

  it('rejects an incorrect password (401)', async () => {
    await request(server())
      .post('/auth/login')
      .send({ method: 'email', identifier: email, password: 'wrong-password' })
      .expect(401);
  });

  it('signs up with mobile (OTP-gated) with a password and logs in with it', async () => {
    const mobile = `+1555${Math.floor(Math.random() * 1e7)}`;
    const code = await requestOtpAndCapture('mobile', mobile);
    const signupRes = await request(server())
      .post('/auth/signup')
      .send({
        method: 'mobile',
        mobile,
        name: 'E2E Mobile Tester',
        password: 'mobileSecret1!',
        code,
      })
      .expect(201);
    expect(signupRes.body.user.authMethods[0].type).toBe('mobile');

    const loginRes = await request(server())
      .post('/auth/login')
      .send({
        method: 'mobile',
        identifier: mobile,
        password: 'mobileSecret1!',
      })
      .expect(201);
    expect(loginRes.body.user.authMethods[0].identifier).toBe(mobile);

    await request(server())
      .post('/auth/login')
      .send({ method: 'mobile', identifier: mobile, password: 'wrong' })
      .expect(401);
  });

  // Email-first signup flow redesign: Step 2 (Username/Password/Name) lets
  // the client choose its own username instead of always auto-generating
  // one, and login accepts that username in place of the email address.
  describe('email-first signup: client-supplied username', () => {
    it('signs up with a chosen username and can log in with it (or the email)', async () => {
      const usernameEmail = `e2e-username-${Date.now()}@example.com`;
      const chosenUsername = `e2e_user_${Date.now()}`;
      const code = await requestOtpAndCapture('email', usernameEmail);
      const signupRes = await request(server())
        .post('/auth/signup')
        .send({
          method: 'email',
          email: usernameEmail,
          name: 'E2E Username Tester',
          username: chosenUsername,
          password: 'Secret123!',
          code,
        })
        .expect(201);
      expect(signupRes.body.user.username).toBe(chosenUsername);

      const loginByUsername = await request(server())
        .post('/auth/login')
        .send({
          method: 'email',
          identifier: chosenUsername,
          password: 'Secret123!',
        })
        .expect(201);
      expect(loginByUsername.body.user.authMethods[0].identifier).toBe(
        usernameEmail,
      );

      // The email itself still works too — username is an alternate path,
      // not a replacement.
      await request(server())
        .post('/auth/login')
        .send({
          method: 'email',
          identifier: usernameEmail,
          password: 'Secret123!',
        })
        .expect(201);
    });

    it('rejects signup with an already-taken username (409)', async () => {
      const takenEmail = `e2e-username-taken-${Date.now()}@example.com`;
      const code = await requestOtpAndCapture('email', takenEmail);
      // Reuses the username from the previous test's `email` account.
      await request(server())
        .post('/auth/signup')
        .send({
          method: 'email',
          email: takenEmail,
          name: 'E2E Username Taken Tester',
          username: 'testusernametaken001',
          password: 'Secret123!',
          code,
        })
        .expect(201);

      const secondEmail = `e2e-username-taken2-${Date.now()}@example.com`;
      const secondCode = await requestOtpAndCapture('email', secondEmail);
      await request(server())
        .post('/auth/signup')
        .send({
          method: 'email',
          email: secondEmail,
          name: 'E2E Username Taken Tester',
          username: 'testusernametaken001',
          password: 'Secret123!',
          code: secondCode,
        })
        .expect(409);
    });

    it('rejects login with an unknown username (404)', async () => {
      await request(server())
        .post('/auth/login')
        .send({
          method: 'email',
          identifier: `never_a_real_username_${Date.now()}`,
          password: 'whatever1!',
        })
        .expect(404);
    });
  });

  it('rate-limits repeated failed login attempts for an identifier (429)', async () => {
    const rlEmail = `e2e-ratelimit-${Date.now()}@example.com`;
    const code = await requestOtpAndCapture('email', rlEmail);
    await request(server())
      .post('/auth/signup')
      .send({
        method: 'email',
        email: rlEmail,
        name: 'E2E Rate Limited Tester',
        password: 'correctPass1!',
        code,
      })
      .expect(201);

    for (let i = 0; i < 5; i++) {
      await request(server())
        .post('/auth/login')
        .send({ method: 'email', identifier: rlEmail, password: 'wrong' })
        .expect(401);
    }

    // Even the correct password is now blocked until the window resets.
    await request(server())
      .post('/auth/login')
      .send({ method: 'email', identifier: rlEmail, password: 'correctPass1!' })
      .expect(429);
  });

  it('resets a password via OTP and can log in with the new one only', async () => {
    const resetEmail = `e2e-reset-${Date.now()}@example.com`;
    const signupCode = await requestOtpAndCapture('email', resetEmail);
    await request(server())
      .post('/auth/signup')
      .send({
        method: 'email',
        email: resetEmail,
        name: 'E2E Reset Tester',
        password: 'oldPassword1!',
        code: signupCode,
      })
      .expect(201);

    const resetCode = await requestOtpAndCapture('email', resetEmail);
    await request(server())
      .post('/auth/reset-password')
      .send({
        identifier: resetEmail,
        code: resetCode,
        newPassword: 'newPassword1!',
      })
      .expect(204);

    await request(server())
      .post('/auth/login')
      .send({
        method: 'email',
        identifier: resetEmail,
        password: 'oldPassword1!',
      })
      .expect(401);

    await request(server())
      .post('/auth/login')
      .send({
        method: 'email',
        identifier: resetEmail,
        password: 'newPassword1!',
      })
      .expect(201);
  });

  // Item 11 — POST /auth/otp/verify: a real, non-consuming correctness+
  // expiry check callable from the OTP-entry screen itself.
  describe('POST /auth/otp/verify', () => {
    it('returns 204 for a correct code and does not consume it — the same code still completes a real signup afterward', async () => {
      const verifyEmail = `e2e-otpverify-${Date.now()}@example.com`;
      const code = await requestOtpAndCapture('email', verifyEmail);

      await request(server())
        .post('/auth/otp/verify')
        .send({ method: 'email', identifier: verifyEmail, code })
        .expect(204);
      // Calling it again still succeeds — genuinely non-consuming.
      await request(server())
        .post('/auth/otp/verify')
        .send({ method: 'email', identifier: verifyEmail, code })
        .expect(204);

      await request(server())
        .post('/auth/signup')
        .send({
          method: 'email',
          email: verifyEmail,
          name: 'E2E OtpVerify Tester',
          password: 'Secret123!',
          code,
        })
        .expect(201);
    });

    it('returns 401 for a wrong code', async () => {
      const verifyEmail = `e2e-otpverify-wrong-${Date.now()}@example.com`;
      await requestOtpAndCapture('email', verifyEmail);
      await request(server())
        .post('/auth/otp/verify')
        .send({ method: 'email', identifier: verifyEmail, code: '000000' })
        .expect(401);
    });
  });

  // Item 13 — requireExistingAccount on POST /auth/otp/request: forgot-
  // password sets this so an unregistered identifier gets an honest 404
  // (with a "sign up instead" CTA on the frontend) instead of a silently
  // sent, never-usable code.
  describe('POST /auth/otp/request with requireExistingAccount', () => {
    it('returns 404 for an identifier with no account', async () => {
      const neverSeen = `e2e-noaccount-${Date.now()}@example.com`;
      await request(server())
        .post('/auth/otp/request')
        .send({
          method: 'email',
          identifier: neverSeen,
          requireExistingAccount: true,
        })
        .expect(404);
    });

    it('still succeeds for an identifier that does have an account', async () => {
      await request(server())
        .post('/auth/otp/request')
        .send({
          method: 'email',
          identifier: email,
          requireExistingAccount: true,
        })
        .expect(200);
    });
  });

  it('GET /me returns the current session user with a valid access token', async () => {
    const res = await request(server())
      .get('/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(res.body.name).toBe('E2E Tester');
  });

  it('rejects /me with no token', async () => {
    await request(server()).get('/me').expect(401);
  });

  it('PATCH /me/onboarding completes onboarding', async () => {
    const res = await request(server())
      .patch('/me/onboarding')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        sports: [{ sport: 'padel', level: 3 }],
        city: 'Berlin',
        bio: 'hi',
        age: 29,
      })
      .expect(200);
    expect(res.body.onboarded).toBe(true);
    expect(res.body.city).toBe('Berlin');
    expect(res.body.age).toBe(29);
  });

  // Onboarding is now optional/skippable (Rally UX flow redesign) — every
  // field is optional, and an empty body is a valid "skip for now" that
  // still marks onboarded:true without touching sports/city/bio/age.
  it('PATCH /me/onboarding with an empty body marks onboarded:true without changing other fields (skip path)', async () => {
    const skipEmail = `e2e-skip-onboarding-${Date.now()}@example.com`;
    const code = await requestOtpAndCapture('email', skipEmail);
    const signupRes = await request(server())
      .post('/auth/signup')
      .send({
        method: 'email',
        email: skipEmail,
        name: 'E2E Skip Onboarding Tester',
        password: 'Secret123!',
        code,
      })
      .expect(201);
    expect(signupRes.body.user.onboarded).toBe(false);
    const skipToken = signupRes.body.tokens.accessToken as string;

    const res = await request(server())
      .patch('/me/onboarding')
      .set('Authorization', `Bearer ${skipToken}`)
      .send({})
      .expect(200);
    expect(res.body.onboarded).toBe(true);
    expect(res.body.city).toBe('');
    expect(res.body.bio).toBe('');
    expect(res.body.age).toBeNull();
    expect(res.body.sports).toEqual([]);
  });

  it('POST /auth/refresh rotates the refresh token and issues a new pair', async () => {
    const res = await request(server())
      .post('/auth/refresh')
      .send({ refreshToken })
      .expect(201);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.refreshToken).not.toBe(refreshToken);

    // Old refresh token is now revoked — must not work twice.
    await request(server())
      .post('/auth/refresh')
      .send({ refreshToken })
      .expect(401);
    refreshToken = res.body.refreshToken;
    accessToken = res.body.accessToken;
  });

  it('links a mobile method, then rejects unlinking the last remaining method', async () => {
    const mobile = `+1555${Math.floor(Math.random() * 1e7)}`;
    const code = await requestOtpAndCapture('mobile', mobile);
    const linkRes = await request(server())
      .post('/auth/link')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ type: 'mobile', identifier: mobile, code })
      .expect(201);
    expect(linkRes.body.authMethods).toHaveLength(2);

    const unlinkMobile = await request(server())
      .delete('/auth/methods/mobile')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(unlinkMobile.body.ok).toBe(true);

    const unlinkEmail = await request(server())
      .delete('/auth/methods/email')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(unlinkEmail.body.ok).toBe(false); // last method must survive
  });

  it('signs up via Telegram with a validly-signed initData payload', async () => {
    const initData = signTelegramInitData(
      Math.floor(Math.random() * 1e9),
      'E2E Telegram User',
    );
    const res = await request(server())
      .post('/auth/signup')
      .send({ method: 'telegram', initData })
      .expect(201);
    expect(res.body.user.authMethods[0].type).toBe('telegram');
    expect(res.body.user.name).toBe('E2E Telegram User');
  });

  it('rejects Telegram signup with a tampered initData signature', async () => {
    const initData = signTelegramInitData(123, 'Mallory');
    // Flip one hex digit inside the hash itself — same length, same format,
    // but no longer a valid signature over the accompanying fields.
    const tampered = initData.replace(
      /hash=([0-9a-f])/,
      (_m, firstChar: string) => `hash=${firstChar === '0' ? '1' : '0'}`,
    );
    await request(server())
      .post('/auth/signup')
      .send({ method: 'telegram', initData: tampered })
      .expect(401);
  });

  it('logs out and revokes the refresh token', async () => {
    await request(server())
      .post('/auth/logout')
      .send({ refreshToken })
      .expect(204);
    await request(server())
      .post('/auth/refresh')
      .send({ refreshToken })
      .expect(401);
  });
});
