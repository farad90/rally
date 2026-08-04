import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Stage 8 deliverable 2 — POST /auth/telegram/bot-session. The bridge that
 * lets the bot service act as a specific Telegram user by exchanging their
 * telegramUserId for a real Rally JWT pair, gated by a shared
 * X-Bot-Service-Token secret so only the trusted bot process can do this
 * (not any public caller).
 */
describe('Bot session bridge (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const createdUserNames: string[] = [];
  const BOT_SERVICE_TOKEN = process.env.BOT_SERVICE_TOKEN!;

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
    await prisma.user.deleteMany({ where: { name: { in: createdUserNames } } });
    await app.close();
  });

  function server() {
    return app.getHttpServer();
  }

  async function requestOtpAndCapture(identifier: string): Promise<string> {
    const res = await request(server())
      .post('/auth/otp/request')
      .send({ method: 'email', identifier })
      .expect(200);
    const captured = (res.body as { devCode?: string }).devCode;
    if (!captured)
      throw new Error(
        'OTP request did not return a devCode (non-production only)',
      );
    return captured;
  }

  async function signUpPlayer(
    name: string,
  ): Promise<{ userId: string; token: string }> {
    createdUserNames.push(name);
    const email = `${name.replace(/\s+/g, '').toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
    const code = await requestOtpAndCapture(email);
    const res = await request(server())
      .post('/auth/signup')
      .send({ method: 'email', email, name, password: 'Secret123!', code })
      .expect(201);
    return { userId: res.body.user.id, token: res.body.tokens.accessToken };
  }

  it('rejects a request with no bot service token', async () => {
    await request(server())
      .post('/auth/telegram/bot-session')
      .send({ telegramUserId: '12345' })
      .expect(401);
  });

  it('rejects a request with the wrong bot service token', async () => {
    await request(server())
      .post('/auth/telegram/bot-session')
      .set('X-Bot-Service-Token', 'wrong-token')
      .send({ telegramUserId: '12345' })
      .expect(401);
  });

  it('404s for a telegram user id with no linked Rally account', async () => {
    await request(server())
      .post('/auth/telegram/bot-session')
      .set('X-Bot-Service-Token', BOT_SERVICE_TOKEN)
      .send({ telegramUserId: `unlinked-${Date.now()}` })
      .expect(404);
  });

  it('mints a real, usable session for a linked telegram user id', async () => {
    const player = await signUpPlayer('BotSessionPlayer');
    const telegramUserId = `tg-${Date.now()}`;
    await prisma.authMethod.create({
      data: {
        userId: player.userId,
        type: 'telegram',
        identifier: telegramUserId,
        verifiedAt: new Date(),
      },
    });

    const res = await request(server())
      .post('/auth/telegram/bot-session')
      .set('X-Bot-Service-Token', BOT_SERVICE_TOKEN)
      .send({ telegramUserId })
      .expect(201);

    expect(res.body.user.id).toBe(player.userId);
    expect(res.body.tokens.accessToken).toEqual(expect.any(String));

    // The minted access token is a real, usable session, not a decoy.
    await request(server())
      .get('/me')
      .set('Authorization', `Bearer ${res.body.tokens.accessToken}`)
      .expect(200);
  });
});
