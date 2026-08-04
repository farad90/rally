import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Roadmap V2 C4 — GET /feature-flags (public evaluation, any authed user)
 * and the /admin/feature-flags CRUD surface (staff-only). Admin access is
 * granted directly via Prisma in this test (isPlatformAdmin has no
 * self-service grant path anywhere in the app — api/scripts/grant-admin.ts
 * is the only real path — so a raw DB write is the correct way to test
 * the admin-guarded surface, not a shortcut).
 */
describe('Feature flags (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const createdUserNames: string[] = [];
  const createdFlagKeys: string[] = [];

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
    await prisma.featureFlag.deleteMany({
      where: { key: { in: createdFlagKeys } },
    });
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
    if (!captured) throw new Error('OTP request did not return a devCode');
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

  async function makeAdmin(
    name: string,
  ): Promise<{ userId: string; token: string }> {
    const player = await signUpPlayer(name);
    await prisma.user.update({
      where: { id: player.userId },
      data: { isPlatformAdmin: true },
    });
    return player;
  }

  describe('GET /feature-flags (public evaluation)', () => {
    it('requires auth', async () => {
      await request(server()).get('/feature-flags').expect(401);
    });

    it('resolves a real DB-seeded flag for an authenticated user', async () => {
      createdFlagKeys.push('e2e_always_on');
      await prisma.featureFlag.create({
        data: {
          key: 'e2e_always_on',
          name: 'E2E always on',
          description: 'test flag',
          enabled: true,
          rolloutPercentage: null,
        },
      });
      const { token } = await signUpPlayer('FFPlayer1');
      const res = await request(server())
        .get('/feature-flags')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body).toMatchObject({ e2e_always_on: true });
    });

    it('a disabled flag resolves false regardless of rollout percentage', async () => {
      createdFlagKeys.push('e2e_disabled');
      await prisma.featureFlag.create({
        data: {
          key: 'e2e_disabled',
          name: 'E2E disabled',
          description: 'test flag',
          enabled: false,
          rolloutPercentage: 100,
        },
      });
      const { token } = await signUpPlayer('FFPlayer2');
      const res = await request(server())
        .get('/feature-flags')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body).toMatchObject({ e2e_disabled: false });
    });
  });

  describe('/admin/feature-flags (staff-only CRUD)', () => {
    it('rejects a non-admin authenticated user with 403', async () => {
      const { token } = await signUpPlayer('FFNotAdmin');
      await request(server())
        .get('/admin/feature-flags')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('a platform admin can create, list, update, and delete a flag end-to-end', async () => {
      const { token } = await makeAdmin('FFAdmin1');
      createdFlagKeys.push('e2e_admin_managed');

      const createRes = await request(server())
        .post('/admin/feature-flags')
        .set('Authorization', `Bearer ${token}`)
        .send({
          key: 'e2e_admin_managed',
          name: 'E2E admin managed',
          description: 'created via e2e test',
        })
        .expect(201);
      expect(createRes.body).toMatchObject({
        key: 'e2e_admin_managed',
        enabled: false,
        rolloutPercentage: null,
      });

      const listRes = await request(server())
        .get('/admin/feature-flags')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(
        (listRes.body as { key: string }[]).some(
          (f) => f.key === 'e2e_admin_managed',
        ),
      ).toBe(true);

      const updateRes = await request(server())
        .patch('/admin/feature-flags/e2e_admin_managed')
        .set('Authorization', `Bearer ${token}`)
        .send({ enabled: true, rolloutPercentage: 50 })
        .expect(200);
      expect(updateRes.body).toMatchObject({
        enabled: true,
        rolloutPercentage: 50,
      });

      await request(server())
        .delete('/admin/feature-flags/e2e_admin_managed')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      await request(server())
        .get('/admin/feature-flags/e2e_admin_managed')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);
    });

    it('rejects creating a flag with a duplicate key with 409', async () => {
      const { token } = await makeAdmin('FFAdmin2');
      createdFlagKeys.push('e2e_dup_key');
      const body = { key: 'e2e_dup_key', name: 'N', description: 'd' };
      await request(server())
        .post('/admin/feature-flags')
        .set('Authorization', `Bearer ${token}`)
        .send(body)
        .expect(201);
      await request(server())
        .post('/admin/feature-flags')
        .set('Authorization', `Bearer ${token}`)
        .send(body)
        .expect(409);
    });
  });
});
