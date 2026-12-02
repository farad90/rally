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

  async function createCompetition(
    token: string,
    body: Record<string, unknown>,
  ) {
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
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: { variant: 'roundRobin' },
      });
      const fixture = competition.stages[0].fixtures[0];

      await request(server())
        .post(`/fixtures/${fixture.id}/result`)
        .set('Authorization', `Bearer ${players[0].token}`)
        .send({
          sets: [
            { you: 6, opp: 2 },
            { you: 6, opp: 3 },
          ],
        })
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
      const disputedFixture = afterDispute.stages[0].fixtures.find(
        (f: { id: string }) => f.id === fixture.id,
      );
      expect(disputedFixture.result.disputedAt).toBeTruthy();
      expect(disputedFixture.result.confirmedByUserId).toBeFalsy();
    });
  });

  describe('organizer override', () => {
    it('resolves a dispute — the organizer can override with a fresh result, which then confirms and progresses', async () => {
      const organizer = (await makePlayers(1, 'OvrOrg'))[0];
      const players = await makePlayers(2, 'OvrPl');
      const competition = await createCompetition(organizer.token, {
        sportId: 'tennis',
        name: 'E2E Override',
        formatType: 'pool',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: { variant: 'roundRobin' },
      });
      const fixture = competition.stages[0].fixtures[0];
      const entryA = fixture.entryAId;
      const entryB = fixture.entryBId;

      await request(server())
        .post(`/fixtures/${fixture.id}/result`)
        .set('Authorization', `Bearer ${players[0].token}`)
        .send({
          sets: [
            { you: 6, opp: 2 },
            { you: 6, opp: 3 },
          ],
        })
        .expect(201);
      await request(server())
        .post(`/fixtures/${fixture.id}/result/dispute`)
        .set('Authorization', `Bearer ${players[1].token}`)
        .expect(201);

      // Non-organizer cannot override.
      await request(server())
        .post(`/fixtures/${fixture.id}/result/override`)
        .set('Authorization', `Bearer ${players[0].token}`)
        .send({
          sets: [
            { a: 6, b: 2 },
            { a: 6, b: 3 },
          ],
        })
        .expect(403);

      const overrideWinner = entryB === fixture.entryBId ? entryB : entryA;
      await request(server())
        .post(`/fixtures/${fixture.id}/result/override`)
        .set('Authorization', `Bearer ${organizer.token}`)
        .send({
          sets: [
            { a: 3, b: 6 },
            { a: 2, b: 6 },
          ],
        }) // entryB wins
        .expect(201);

      const after = await getCompetition(competition.id);
      const stage = after.stages[0];
      const fx = stage.fixtures.find(
        (f: { id: string }) => f.id === fixture.id,
      );
      expect(fx.status).toBe('played');
      expect(fx.result.confirmedByUserId).toBe(organizer.userId);
      expect(fx.result.disputedAt).toBeFalsy();
      expect(fx.result.winnerEntryId).toBe(overrideWinner);
      const winnerStanding = stage.standingEntries.find(
        (s: { entryId: string }) => s.entryId === entryB,
      );
      expect(winnerStanding.record.wins).toBe(1);
    });

    it('lets the organizer — never a player — correct a confirmed result', async () => {
      const organizer = (await makePlayers(1, 'OvrOrg2'))[0];
      const players = await makePlayers(2, 'OvrPl2');
      const competition = await createCompetition(organizer.token, {
        sportId: 'tennis',
        name: 'E2E Override Confirmed',
        formatType: 'pool',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: { variant: 'roundRobin' },
      });
      const fixture = competition.stages[0].fixtures[0];
      await request(server())
        .post(`/fixtures/${fixture.id}/result`)
        .set('Authorization', `Bearer ${players[0].token}`)
        .send({
          sets: [
            { you: 6, opp: 2 },
            { you: 6, opp: 3 },
          ],
        })
        .expect(201);
      await request(server())
        .post(`/fixtures/${fixture.id}/result/confirm`)
        .set('Authorization', `Bearer ${players[1].token}`)
        .expect(201);

      await request(server())
        .post(`/fixtures/${fixture.id}/result/dispute`)
        .set('Authorization', `Bearer ${players[1].token}`)
        .expect(400);

      const straightSetsForB = {
        sets: [
          { a: 2, b: 6 },
          { a: 3, b: 6 },
        ],
      };
      await request(server())
        .post(`/fixtures/${fixture.id}/result/override`)
        .set('Authorization', `Bearer ${players[1].token}`)
        .send(straightSetsForB)
        .expect(403);
      await request(server())
        .post(`/fixtures/${fixture.id}/result/override`)
        .set('Authorization', `Bearer ${organizer.token}`)
        .send(straightSetsForB)
        .expect(201);

      // standings follow the corrected winner
      const after = await getCompetition(competition.id);
      const standing = after.stages[0].standingEntries.find(
        (s: { entryId: string }) => s.entryId === fixture.entryBId,
      );
      expect(standing.record.wins).toBe(1);
    });
  });

  describe('Team tie resolution', () => {
    it('a tie resolves once mostRubbersWon is clinched, without every rubber being played, and correctly advances the bracket', async () => {
      const players = await makePlayers(4, 'RptTm');
      const competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Team Reporting',
        formatType: 'team',
        entries: players.map((p) => ({
          type: 'team',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: { seedingMethod: 'registrationOrder' },
      });

      let stage = competition.stages[0];
      const ties = stage.fixtures.filter(
        (f: {
          parentFixtureId: string | null;
          entryAId: string | null;
          entryBId: string | null;
        }) => !f.parentFixtureId && f.entryAId && f.entryBId,
      );
      expect(ties).toHaveLength(2);
      const tie = ties[0];
      const teamAId = tie.entryAId;
      const teamBId = tie.entryBId;
      const teamAPlayer = players.find(
        (p) =>
          p.userId ===
          (stage.entries.find((e: { id: string }) => e.id === teamAId)
            ?.memberUserIds ?? [])[0],
      )!;
      const teamBPlayer = players.find(
        (p) =>
          p.userId ===
          (stage.entries.find((e: { id: string }) => e.id === teamBId)
            ?.memberUserIds ?? [])[0],
      )!;

      const rubbers = stage.fixtures
        .filter(
          (f: { parentFixtureId: string }) => f.parentFixtureId === tie.id,
        )
        .sort(
          (a: { round: number }, b: { round: number }) => a.round - b.round,
        );
      expect(rubbers).toHaveLength(3);

      // Team A wins rubbers 1 and 2 — 2-of-3 clinches mostRubbersWon
      // (the default tieDecisionRule) before rubber 3 is ever played.
      for (const rubber of rubbers.slice(0, 2)) {
        await request(server())
          .post(`/fixtures/${rubber.id}/result`)
          .set('Authorization', `Bearer ${teamAPlayer.token}`)
          .send({
            sets: [
              { you: 6, opp: 1 },
              { you: 6, opp: 2 },
            ],
          })
          .expect(201);
        await request(server())
          .post(`/fixtures/${rubber.id}/result/confirm`)
          .set('Authorization', `Bearer ${teamBPlayer.token}`)
          .expect(201);
      }

      const afterClinch = await getCompetition(competition.id);
      stage = afterClinch.stages[0];
      const resolvedTie = stage.fixtures.find(
        (f: { id: string }) => f.id === tie.id,
      );
      expect(resolvedTie.status).toBe('played');
      expect(resolvedTie.result.winnerEntryId).toBe(teamAId);

      // The third rubber is still unplayed and untouched — not required.
      const thirdRubber = stage.fixtures.find(
        (f: { id: string }) => f.id === rubbers[2].id,
      );
      expect(thirdRubber.status).toBe('pending');
      expect(thirdRubber.result).toBeFalsy();

      // Bracket progression: confirming the rubbers must never have been
      // mistaken for a tie-level round result (the stage 8.9 bug this
      // fix targets) — Team A's id must appear in exactly the round-2
      // shell fed by this tie, nowhere else.
      const round2 = stage.fixtures.filter(
        (f: { parentFixtureId: string | null; round: number | null }) =>
          !f.parentFixtureId && f.round === 2,
      );
      const round2SlotsWithTeamA = round2.filter(
        (f: { entryAId: string | null; entryBId: string | null }) =>
          f.entryAId === teamAId || f.entryBId === teamAId,
      );
      expect(round2SlotsWithTeamA).toHaveLength(1);
    });
  });

  // The 8.9 verification gate calls for "at least one progression-trigger
  // test per family that didn't already have one" — Stage 8.7's own
  // League/Custom e2e coverage (competitions.e2e-spec.ts) only asserted
  // seeding shape, never that a confirmed result actually reaches
  // StandingsService.recomputePoolStandings through the real endpoint.
  describe('League — confirmed result updates standings', () => {
    it('confirming a result recomputes points/rank on the League pool stage', async () => {
      const organizer = (await makePlayers(1, 'RptLgOrg'))[0];
      const players = await makePlayers(2, 'RptLg');
      const competition = await createCompetition(organizer.token, {
        sportId: 'tennis',
        name: 'E2E League Reporting',
        formatType: 'league',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
      });
      const fixture = competition.stages[0].fixtures[0];

      await request(server())
        .post(`/fixtures/${fixture.id}/result`)
        .set('Authorization', `Bearer ${players[0].token}`)
        .send({
          sets: [
            { you: 6, opp: 2 },
            { you: 6, opp: 3 },
          ],
        })
        .expect(201);
      await request(server())
        .post(`/fixtures/${fixture.id}/result/confirm`)
        .set('Authorization', `Bearer ${players[1].token}`)
        .expect(201);

      const after = await getCompetition(competition.id);
      const winnerId = fixture.entryAId; // players[0] reported as themselves
      const winnerStanding = after.stages[0].standingEntries.find(
        (s: { entryId: string }) => s.entryId === winnerId,
      );
      expect(winnerStanding.record.wins).toBe(1);
      expect(winnerStanding.points).toBeGreaterThan(0);
    });
  });

  describe('Custom — confirmed result on stage[0] updates its standings', () => {
    it('a confirmed result on the seeded stages[0] recomputes that pool stage’s standings', async () => {
      const organizer = (await makePlayers(1, 'RptCuOrg'))[0];
      const players = await makePlayers(2, 'RptCu');
      const competition = await createCompetition(organizer.token, {
        sportId: 'tennis',
        name: 'E2E Custom Reporting',
        formatType: 'custom',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        stages: [
          { type: 'pool', config: { variant: 'roundRobin' } },
          {
            type: 'bracket',
            config: {},
            fromCondition: { type: 'top-n-exit', n: 1 },
          },
        ],
      });
      const poolStage = competition.stages[0];
      const fixture = poolStage.fixtures[0];

      await request(server())
        .post(`/fixtures/${fixture.id}/result`)
        .set('Authorization', `Bearer ${players[0].token}`)
        .send({
          sets: [
            { you: 6, opp: 1 },
            { you: 6, opp: 2 },
          ],
        })
        .expect(201);
      await request(server())
        .post(`/fixtures/${fixture.id}/result/confirm`)
        .set('Authorization', `Bearer ${players[1].token}`)
        .expect(201);

      const after = await getCompetition(competition.id);
      const resolvedPool = after.stages.find(
        (s: { id: string }) => s.id === poolStage.id,
      );
      const winnerStanding = resolvedPool.standingEntries.find(
        (s: { entryId: string }) => s.entryId === fixture.entryAId,
      );
      expect(winnerStanding.record.wins).toBe(1);
      // stages[1] (the placeholder bracket) is untouched by this —
      // populating it is the organizer-triggered advance step, not
      // implicit on a single confirmed result.
      const bracketStage = after.stages.find(
        (s: { id: string }) => s.id !== poolStage.id,
      );
      expect(bracketStage.entries).toHaveLength(0);
    });
  });
});
