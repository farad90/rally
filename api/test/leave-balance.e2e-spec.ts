import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Stage 8 deliverable 5 — GET /stages/:id/leave-balance?entryId=. The
 * bot's leave toggle needs this real read; only the write side
 * (POST /stages/:id/leaves) existed before this.
 */
describe('Ladder leave balance (e2e)', () => {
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
    const testUsers = await prisma.user.findMany({
      where: { name: { in: createdUserNames } },
    });
    await prisma.competition.deleteMany({
      where: { createdByUserId: { in: testUsers.map((u) => u.id) } },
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

  let player: { userId: string; token: string };
  let stageId: string;
  let entryId: string;

  beforeAll(async () => {
    player = await signUpPlayer('LeaveBalPlayer');
    const opponent = await signUpPlayer('LeaveBalOpponent');
    const competition = await request(server())
      .post('/competitions')
      .set('Authorization', `Bearer ${player.token}`)
      .send({
        sportId: 'tennis',
        name: 'E2E Leave Balance Ladder',
        formatType: 'ladder',
        entries: [
          {
            type: 'player',
            memberUserIds: [player.userId],
            name: 'LeaveBalPlayer',
          },
          {
            type: 'player',
            memberUserIds: [opponent.userId],
            name: 'LeaveBalOpponent',
          },
        ],
        formatRulesConfig: {
          initialSeeding: 'registrationOrder',
          leaveDaysPerCycle: 14,
        },
      })
      .expect(201);
    stageId = competition.body.stages[0].id;
    entryId = competition.body.stages[0].entries.find(
      (e: { name: string }) => e.name === 'LeaveBalPlayer',
    ).id;
  });

  it('starts with the full allowance available and no active leave', async () => {
    const res = await request(server())
      .get(`/stages/${stageId}/leave-balance`)
      .query({ entryId })
      .set('Authorization', `Bearer ${player.token}`)
      .expect(200);
    expect(res.body).toEqual({
      leaveDaysPerCycle: 14,
      daysUsed: 0,
      daysRemaining: 14,
      activeLeave: null,
    });
  });

  it('reflects a declared leave: reduced remaining days, and activeLeave when currently within it', async () => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 5);

    await request(server())
      .post(`/stages/${stageId}/leaves`)
      .set('Authorization', `Bearer ${player.token}`)
      .send({
        entryId,
        startDate: start.toISOString(),
        endDate: end.toISOString(),
      })
      .expect(201);

    const res = await request(server())
      .get(`/stages/${stageId}/leave-balance`)
      .query({ entryId })
      .set('Authorization', `Bearer ${player.token}`)
      .expect(200);
    expect(res.body.daysUsed).toBe(5);
    expect(res.body.daysRemaining).toBe(9);
    expect(res.body.activeLeave).not.toBeNull();
  });

  it('rejects a caller who is not a member of the entry', async () => {
    const outsider = await signUpPlayer('LeaveBalOutsider');
    await request(server())
      .get(`/stages/${stageId}/leave-balance`)
      .query({ entryId })
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(403);
  });
});
