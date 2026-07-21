import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Stage 7.5 addition — see WIRING-PROGRESS.md deliverable 4a. Covers the
 * two minimal read aggregates added so the mobile app's Competitions tab
 * and Alerts can discover what belongs to the caller (the Stage 7 backend
 * shipped with no list/search endpoints at all).
 */
describe('Me aggregates (e2e)', () => {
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

  function entryFor(
    stage: { entries: { id: string; name: string }[] },
    playerName: string,
  ) {
    return stage.entries.find((e) => e.name === playerName)!.id;
  }

  let organizer: { userId: string; token: string };
  let opponent: { userId: string; token: string };
  let competition: {
    id: string;
    stages: { id: string; entries: { id: string; name: string }[] }[];
  };
  let stageId: string;

  beforeAll(async () => {
    organizer = await signUpPlayer('MeAggOrganizer');
    opponent = await signUpPlayer('MeAggOpponent');

    const res = await request(server())
      .post('/competitions')
      .set('Authorization', `Bearer ${organizer.token}`)
      .send({
        sportId: 'tennis',
        name: 'E2E Me-Aggregates Ladder',
        formatType: 'ladder',
        entries: [
          {
            type: 'player',
            memberUserIds: [organizer.userId],
            name: 'MeAggOrganizer',
          },
          {
            type: 'player',
            memberUserIds: [opponent.userId],
            name: 'MeAggOpponent',
          },
        ],
        formatRulesConfig: { initialSeeding: 'registrationOrder' },
      })
      .expect(201);
    competition = res.body;
    stageId = competition.stages[0].id;
  });

  describe('GET /me/competitions', () => {
    it("lists the organizer's competition with role 'both' (created it AND has an Entry)", async () => {
      const res = await request(server())
        .get('/me/competitions')
        .set('Authorization', `Bearer ${organizer.token}`)
        .expect(200);
      const mine = res.body.find(
        (c: { id: string }) => c.id === competition.id,
      );
      expect(mine).toBeDefined();
      expect(mine.role).toBe('both');
      expect(mine.stages).toHaveLength(1);
    });

    it("lists a pure player's competition with role 'player'", async () => {
      const res = await request(server())
        .get('/me/competitions')
        .set('Authorization', `Bearer ${opponent.token}`)
        .expect(200);
      const mine = res.body.find(
        (c: { id: string }) => c.id === competition.id,
      );
      expect(mine).toBeDefined();
      expect(mine.role).toBe('player');
    });

    it('requires auth', () => {
      return request(server()).get('/me/competitions').expect(401);
    });
  });

  describe('GET /me/challenges', () => {
    let challengeId: string;

    beforeAll(async () => {
      const stage = competition.stages[0];
      // Ladder reach is directional (default challengeReachDown: 0) — the
      // lower-ranked entry (MeAggOpponent, rank 2, seeded second) must be
      // the challenger; rank 1 challenging rank 2 would be "reaching down"
      // and is rejected by default.
      const res = await request(server())
        .post(`/stages/${stageId}/challenges`)
        .set('Authorization', `Bearer ${opponent.token}`)
        .send({
          challengerEntryId: entryFor(stage, 'MeAggOpponent'),
          challengedEntryId: entryFor(stage, 'MeAggOrganizer'),
        })
        .expect(201);
      challengeId = res.body.id;
    });

    it('shows the challenge as outgoing for the challenger', async () => {
      const res = await request(server())
        .get('/me/challenges')
        .set('Authorization', `Bearer ${opponent.token}`)
        .expect(200);
      const mine = res.body.find((c: { id: string }) => c.id === challengeId);
      expect(mine).toBeDefined();
      expect(mine.direction).toBe('outgoing');
      expect(mine.opponentName).toBe('MeAggOrganizer');
      expect(mine.competitionId).toBe(competition.id);
    });

    it('shows the same challenge as incoming for the challenged entry', async () => {
      const res = await request(server())
        .get('/me/challenges')
        .set('Authorization', `Bearer ${organizer.token}`)
        .expect(200);
      const mine = res.body.find((c: { id: string }) => c.id === challengeId);
      expect(mine).toBeDefined();
      expect(mine.direction).toBe('incoming');
      expect(mine.opponentName).toBe('MeAggOpponent');
    });

    it('filters by status', async () => {
      const res = await request(server())
        .get('/me/challenges')
        .query({ status: 'pending' })
        .set('Authorization', `Bearer ${organizer.token}`)
        .expect(200);
      expect(
        (res.body as { status: string }[]).every((c) => c.status === 'pending'),
      ).toBe(true);

      const noneAccepted = await request(server())
        .get('/me/challenges')
        .query({ status: 'accepted' })
        .set('Authorization', `Bearer ${organizer.token}`)
        .expect(200);
      expect(
        noneAccepted.body.find((c: { id: string }) => c.id === challengeId),
      ).toBeUndefined();
    });
  });
});
