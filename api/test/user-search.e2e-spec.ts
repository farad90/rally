import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Stage 8 deliverable 1 — GET /users/search?q=&role=. Minimal directory so
 * the Mini App can resolve a name to a user id (pick-opponent/coach-contact/
 * entries pickers, deliverable 6) — not a general search feature.
 */
describe('User search (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const createdUserNames: string[] = [];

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

  let requester: { userId: string; token: string };

  beforeAll(async () => {
    requester = await signUpPlayer('SearchRequester');
  });

  it('requires auth', () => {
    return request(server()).get('/users/search').expect(401);
  });

  it('finds a user by case-insensitive name substring', async () => {
    const unique = `ZolaSearchTarget${Date.now()}`;
    await signUpPlayer(unique);

    const res = await request(server())
      .get('/users/search')
      .query({ q: unique.toLowerCase() })
      .set('Authorization', `Bearer ${requester.token}`)
      .expect(200);

    expect(res.body.some((u: { name: string }) => u.name === unique)).toBe(
      true,
    );
    const hit = res.body.find((u: { name: string }) => u.name === unique);
    expect(hit).toMatchObject({
      name: unique,
      initials: expect.any(String),
      tone: expect.any(String),
    });
  });

  it('filters by role', async () => {
    const coachName = `SearchCoach${Date.now()}`;
    const coach = await signUpPlayer(coachName);
    await prisma.role.create({ data: { userId: coach.userId, type: 'coach' } });

    const playerName = `SearchPlayerOnly${Date.now()}`;
    await signUpPlayer(playerName);

    const uniquePrefix = 'SearchCoach';
    const withRole = await request(server())
      .get('/users/search')
      .query({ q: uniquePrefix, role: 'coach' })
      .set('Authorization', `Bearer ${requester.token}`)
      .expect(200);
    expect(
      withRole.body.some((u: { name: string }) => u.name === coachName),
    ).toBe(true);

    const withoutRoleMatch = await request(server())
      .get('/users/search')
      .query({ q: playerName, role: 'coach' })
      .set('Authorization', `Bearer ${requester.token}`)
      .expect(200);
    expect(withoutRoleMatch.body).toHaveLength(0);
  });

  it('rejects an unknown role', async () => {
    await request(server())
      .get('/users/search')
      .query({ role: 'not-a-real-role' })
      .set('Authorization', `Bearer ${requester.token}`)
      .expect(400);
  });
});
