import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Stage 7.5 addition — see WIRING-PROGRESS.md deliverable 5a. Covers the
 * minimal `GET /communities` list/search endpoint added because the
 * backend shipped Stage 7 with no way to discover a community to join.
 */
describe('Communities list (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const createdUserNames: string[] = [];
  const createdCommunityNames: string[] = [];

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
    await prisma.community.deleteMany({
      where: { name: { in: createdCommunityNames } },
    });
    await prisma.user.deleteMany({ where: { name: { in: createdUserNames } } });
    await app.close();
  });

  function server() {
    return app.getHttpServer();
  }

  async function requestOtpAndCapture(identifier: string): Promise<string> {
    let captured: string | undefined;
    const spy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation((message: unknown) => {
        const match = /= (\d{6}) \(dev stub/.exec(String(message));
        if (match) captured = match[1];
      });
    await request(server())
      .post('/auth/otp/request')
      .send({ method: 'email', identifier })
      .expect(204);
    spy.mockRestore();
    if (!captured) throw new Error('OTP code was not captured');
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
      .send({ method: 'email', email, name, password: 'secret123', code })
      .expect(201);
    return { userId: res.body.user.id, token: res.body.tokens.accessToken };
  }

  async function createCommunity(token: string, body: Record<string, unknown>) {
    createdCommunityNames.push(body.name as string);
    const res = await request(server())
      .post('/communities')
      .set('Authorization', `Bearer ${token}`)
      .send(body)
      .expect(201);
    return res.body;
  }

  it('lists public communities without auth', async () => {
    const manager = await signUpPlayer('CommListMgr1');
    const unique = `Riverside Tennis Club ${Date.now()}`;
    await createCommunity(manager.token, {
      name: unique,
      sports: ['tennis'],
      visibility: 'public',
    });

    const res = await request(server()).get('/communities').expect(200);
    expect(
      (res.body as { name: string }[]).some((c) => c.name === unique),
    ).toBe(true);
  });

  it('filters by name substring (case-insensitive)', async () => {
    const manager = await signUpPlayer('CommListMgr2');
    const unique = `PadelZoneXYZ ${Date.now()}`;
    await createCommunity(manager.token, {
      name: unique,
      sports: ['padel'],
      visibility: 'public',
    });

    const res = await request(server())
      .get('/communities')
      .query({ search: 'padelzonexyz' })
      .expect(200);
    expect(
      (res.body as { name: string }[]).every((c) =>
        c.name.toLowerCase().includes('padelzonexyz'),
      ),
    ).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('filters by sport', async () => {
    const manager = await signUpPlayer('CommListMgr3');
    const unique = `Pickleball Only Club ${Date.now()}`;
    await createCommunity(manager.token, {
      name: unique,
      sports: ['pickleball'],
      visibility: 'public',
    });

    const matching = await request(server())
      .get('/communities')
      .query({ search: unique, sport: 'pickleball' })
      .expect(200);
    expect(matching.body.length).toBe(1);

    const nonMatching = await request(server())
      .get('/communities')
      .query({ search: unique, sport: 'tennis' })
      .expect(200);
    expect(nonMatching.body.length).toBe(0);
  });

  it('excludes private communities', async () => {
    const manager = await signUpPlayer('CommListMgr4');
    const unique = `Secret Club ${Date.now()}`;
    await createCommunity(manager.token, {
      name: unique,
      sports: ['tennis'],
      visibility: 'private',
    });

    const res = await request(server())
      .get('/communities')
      .query({ search: unique })
      .expect(200);
    expect(res.body.length).toBe(0);
  });
});
