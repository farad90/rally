import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Stage 8.9 Item 2 — non-ladder score reporting via the generic
 * POST /fixtures/:id/result[/confirm|/dispute] endpoints (already
 * generic/format-agnostic since Stage 7, previously only exercised by the
 * ladder chat flow). Covers the confirm/dispute round-trip for a plain
 * pool fixture and the Team tie-resolution path this stage added,
 * including the parentFixtureId round-number collision bug fix (a
 * confirmed rubber must never be mistaken for a tie-level result by the
 * bracket/pool progression dispatch).
 */
describe('Reporting (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const createdUserNames: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
    prisma = moduleFixture.get(PrismaService);
  });

  afterAll(async () => {
    const testUsers = await prisma.user.findMany({ where: { name: { in: createdUserNames } } });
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
    if (!captured) throw new Error('OTP request did not return a devCode');
    return captured;
  }

  async function signUpPlayer(name: string): Promise<{ userId: string; token: string }> {
    createdUserNames.push(name);
    const email = `${name.replace(/\s+/g, '').toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
    const code = await requestOtpAndCapture(email);
    const res = await request(server())
      .post('/auth/signup')
      .send({ method: 'email', email, name, password: 'secret123', code })
      .expect(201);
    return { userId: res.body.user.id, token: res.body.tokens.accessToken };
  }

  interface Player {
    name: string;
    userId: string;
    token: string;
  }
  async function makePlayers(count: number, prefix: string): Promise<Player[]> {
    const players: Player[] = [];
    for (let i = 1; i <= count; i++) {
      const { userId, token } = await signUpPlayer(`${prefix}${i}`);
      players.push({ name: `${prefix}${i}`, userId, token });
    }
    return players;
  }

  async function createCompetition(token: string, body: Record<string, unknown>) {
    const res = await request(server())
      .post('/competitions')
      .set('Authorization', `Bearer ${token}`)
      .send(body)
      .expect(201);
    return res.body;
  }

  async function getCompetition(id: string) {
    const res = await request(server()).get(`/competitions/${id}`).expect(200);
    return res.body;
  }

  describe('confirm / dispute round-trip', () => {
    it('the reporter cannot self-confirm; the opponent can confirm or dispute', async () => {
      const organizer = (await makePlayers(1, 'RptOrg'))[0];
      const players = await makePlayers(2, 'RptPl');
      const competition = await createCompetition(organizer.token, {
        sportId: 'tennis',
        name: 'E2E Reporting Pool',
        formatType: 'pool',
        entries: players.map((p) => ({ type: 'player', memberUserIds: [p.userId], name: p.name })),
        formatRulesConfig: { variant: 'roundRobin' },
      });
      const fixture = competition.stages[0].fixtures[0];

      await request(server())
        .post(`/fixtures/${fixture.id}/result`)
        .set('Authorization', `Bearer ${players[0].token}`)
        .send({ sets: [{ you: 6, opp: 2 }, { you: 6, opp: 3 }] })
        .expect(201);

      await request(server())
        .post(`/fixtures/${fixture.id}/result/confirm`)
        .set('Authorization', `Bearer ${players[0].token}`)
        .expect(403);

      await request(server())
        .post(`/fixtures/${fixture.id}/result/dispute`)
        .set('Authorization', `Bearer ${players[1].token}`)
        .expect(201);

      const afterDispute = await getCompetition(competition.id);
      const disputedFixture = afterDispute.stages[0].fixtures.find((f: { id: string }) => f.id === fixture.id);
      expect(disputedFixture.result.disputedAt).toBeTruthy();
      expect(disputedFixture.result.confirmedByUserId).toBeFalsy();
    });
  });

  describe('Team tie resolution', () => {
    it('a tie resolves once mostRubbersWon is clinched, without every rubber being played, and correctly advances the bracket', async () => {
      const players = await makePlayers(4, 'RptTm');
      const competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Team Reporting',
        formatType: 'team',
        entries: players.map((p) => ({ type: 'team', memberUserIds: [p.userId], name: p.name })),
        formatRulesConfig: { seedingMethod: 'registrationOrder' },
      });

      let stage = competition.stages[0];
      const ties = stage.fixtures.filter(
        (f: { parentFixtureId: string | null; entryAId: string | null; entryBId: string | null }) =>
          !f.parentFixtureId && f.entryAId && f.entryBId,
      );
      expect(ties).toHaveLength(2);
      const tie = ties[0];
      const teamAId = tie.entryAId;
      const teamBId = tie.entryBId;
      const teamAPlayer = players.find((p) => p.userId === (stage.entries.find((e: { id: string }) => e.id === teamAId)?.memberUserIds ?? [])[0])!;
      const teamBPlayer = players.find((p) => p.userId === (stage.entries.find((e: { id: string }) => e.id === teamBId)?.memberUserIds ?? [])[0])!;

      const rubbers = stage.fixtures
        .filter((f: { parentFixtureId: string }) => f.parentFixtureId === tie.id)
        .sort((a: { round: number }, b: { round: number }) => a.round - b.round);
      expect(rubbers).toHaveLength(3);

      // Team A wins rubbers 1 and 2 — 2-of-3 clinches mostRubbersWon
      // (the default tieDecisionRule) before rubber 3 is ever played.
      for (const rubber of rubbers.slice(0, 2)) {
        await request(server())
          .post(`/fixtures/${rubber.id}/result`)
          .set('Authorization', `Bearer ${teamAPlayer.token}`)
          .send({ sets: [{ you: 6, opp: 1 }, { you: 6, opp: 2 }] })
          .expect(201);
        await request(server())
          .post(`/fixtures/${rubber.id}/result/confirm`)
          .set('Authorization', `Bearer ${teamBPlayer.token}`)
          .expect(201);
      }

      const afterClinch = await getCompetition(competition.id);
      stage = afterClinch.stages[0];
      const resolvedTie = stage.fixtures.find((f: { id: string }) => f.id === tie.id);
      expect(resolvedTie.status).toBe('played');
      expect(resolvedTie.result.winnerEntryId).toBe(teamAId);

      // The third rubber is still unplayed and untouched — not required.
      const thirdRubber = stage.fixtures.find((f: { id: string }) => f.id === rubbers[2].id);
      expect(thirdRubber.status).toBe('pending');
      expect(thirdRubber.result).toBeFalsy();

      // Bracket progression: confirming the rubbers must never have been
      // mistaken for a tie-level round result (the stage 8.9 bug this
      // fix targets) — Team A's id must appear in exactly the round-2
      // shell fed by this tie, nowhere else.
      const round2 = stage.fixtures.filter(
        (f: { parentFixtureId: string | null; round: number | null }) => !f.parentFixtureId && f.round === 2,
      );
      const round2SlotsWithTeamA = round2.filter(
        (f: { entryAId: string | null; entryBId: string | null }) => f.entryAId === teamAId || f.entryBId === teamAId,
      );
      expect(round2SlotsWithTeamA).toHaveLength(1);
    });
  });
});
