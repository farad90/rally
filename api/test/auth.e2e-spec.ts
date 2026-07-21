import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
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
      where: { name: { in: ['E2E Tester', 'E2E Telegram User'] } },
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
    let captured: string | undefined;
    const spy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation((message: unknown) => {
        const text = String(message);
        const match = /= (\d{6}) \(dev stub/.exec(text);
        if (match) captured = match[1];
      });
    await request(server())
      .post('/auth/otp/request')
      .send({ method, identifier })
      .expect(204);
    spy.mockRestore();
    if (!captured)
      throw new Error('OTP code was not captured from the dev-stub log');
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
        password: 'secret123',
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
        password: 'secret123',
        code,
      })
      .expect(409);
  });

  it('logs in with a valid OTP code', async () => {
    const code = await requestOtpAndCapture('email', email);
    const res = await request(server())
      .post('/auth/login')
      .send({ method: 'email', identifier: email, code })
      .expect(201);
    expect(res.body.user.authMethods[0].identifier).toBe(email);
  });

  it('rejects login for an identifier that never signed up (404, not auto-signup)', async () => {
    const neverSeen = `nope-${Date.now()}@example.com`;
    const code = await requestOtpAndCapture('email', neverSeen);
    await request(server())
      .post('/auth/login')
      .send({ method: 'email', identifier: neverSeen, code })
      .expect(404);
  });

  it('rejects a wrong OTP code', async () => {
    await requestOtpAndCapture('email', email);
    await request(server())
      .post('/auth/login')
      .send({ method: 'email', identifier: email, code: '000000' })
      .expect(401);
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
      })
      .expect(200);
    expect(res.body.onboarded).toBe(true);
    expect(res.body.city).toBe('Berlin');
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
