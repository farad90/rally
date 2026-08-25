import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * End-to-end coverage for the Competition Engine core (Stage 7 Phase 3)
 * against a real local Postgres — the Ladder Rules Engine's challenge
 * lifecycle (reach/cooldown/decline), bracket seeding + round advancement
 * to a champion, and round-robin pool standings.
 */
describe('Competitions (e2e)', () => {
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
    // Competition.createdByUserId has no onDelete: Cascade (intentional —
    // preserves organizer history in production), so competitions created
    // by these test users must go first.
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

  interface Player {
    name: string;
    userId: string;
    token: string;
  }
  async function makePlayers(count: number, prefix: string): Promise<Player[]> {
    const players: Player[] = [];
    for (let i = 1; i <= count; i++) {
      const name = `${prefix}${i}`;
      const { userId, token } = await signUpPlayer(name);
      players.push({ name, userId, token });
    }
    return players;
  }

  function entryFor(
    stage: { entries: { id: string; name: string }[] },
    playerName: string,
  ) {
    return stage.entries.find((e) => e.name === playerName)!.id;
  }

  async function playAndConfirm(
    fixtureId: string,
    winnerToken: string,
    loserToken: string,
  ) {
    await request(server())
      .post(`/fixtures/${fixtureId}/result`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({
        sets: [
          { you: 6, opp: 2 },
          { you: 6, opp: 1 },
        ],
      })
      .expect(201);
    await request(server())
      .post(`/fixtures/${fixtureId}/result/confirm`)
      .set('Authorization', `Bearer ${loserToken}`)
      .expect(201);
  }

  async function getCompetition(id: string) {
    const res = await request(server()).get(`/competitions/${id}`).expect(200);
    return res.body;
  }

  describe('Ladder', () => {
    let players: Player[];
    let competition: {
      id: string;
      stages: { id: string; entries: { id: string; name: string }[] }[];
    };
    let stageId: string;

    beforeAll(async () => {
      players = await makePlayers(5, 'Ldr');
      competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Ladder',
        formatType: 'ladder',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: { initialSeeding: 'registrationOrder' },
      });
      stageId = competition.stages[0].id;
    });

    it('seeds entries in registration order with sequential ranks', () => {
      const standings = competition.stages[0].entries;
      expect(standings.map((e: { name: string }) => e.name)).toEqual([
        'Ldr1',
        'Ldr2',
        'Ldr3',
        'Ldr4',
        'Ldr5',
      ]);
    });

    it('rejects a challenge to an entry outside reach (default reachUp: 3)', async () => {
      const stage = competition.stages[0];
      // Ldr5 (rank 5) can reach up to Ldr2..Ldr4 (reachUp 3); Ldr1 is out of reach.
      const res = await request(server())
        .post(`/stages/${stageId}/challenges`)
        .set('Authorization', `Bearer ${players[4].token}`)
        .send({
          challengerEntryId: entryFor(stage, 'Ldr5'),
          challengedEntryId: entryFor(stage, 'Ldr1'),
        })
        .expect(400);
      expect(res.body.message).toMatch(/not currently challengeable/);
    });

    it('issues a challenge, accepts it, and applies a cascade standings update on confirmed result', async () => {
      const stage = competition.stages[0];
      const challengerEntryId = entryFor(stage, 'Ldr4'); // rank 4
      const challengedEntryId = entryFor(stage, 'Ldr2'); // rank 2, within reachUp 3

      const challenge = await request(server())
        .post(`/stages/${stageId}/challenges`)
        .set('Authorization', `Bearer ${players[3].token}`)
        .send({ challengerEntryId, challengedEntryId })
        .expect(201);
      expect(challenge.body.status).toBe('pending');

      const accepted = await request(server())
        .post(`/challenges/${challenge.body.id}/respond`)
        .set('Authorization', `Bearer ${players[1].token}`)
        .send({ accept: true })
        .expect(201);
      expect(accepted.body.status).toBe('accepted');
      const fixtureId = accepted.body.fixtureId;

      // Ldr4 (challenger) beats Ldr2 (challenged) — reported from the challenger's side.
      await request(server())
        .post(`/fixtures/${fixtureId}/result`)
        .set('Authorization', `Bearer ${players[3].token}`)
        .send({
          sets: [
            { you: 6, opp: 3 },
            { you: 6, opp: 4 },
          ],
        })
        .expect(201);
      await request(server())
        .post(`/fixtures/${fixtureId}/result/confirm`)
        .set('Authorization', `Bearer ${players[1].token}`)
        .expect(201);

      const after = await request(server())
        .get(`/competitions/${competition.id}`)
        .expect(200);
      const standings = after.body.stages[0].standingEntries.sort(
        (a: { rank: number }, b: { rank: number }) => a.rank - b.rank,
      );
      const entryNames = Object.fromEntries(
        after.body.stages[0].entries.map((e: { id: string; name: string }) => [
          e.id,
          e.name,
        ]),
      );
      const order = standings.map(
        (s: { entryId: string }) => entryNames[s.entryId],
      );
      // cascade: Ldr4 takes Ldr2's rank(2); Ldr2, Ldr3 each shift down one.
      expect(order).toEqual(['Ldr1', 'Ldr4', 'Ldr2', 'Ldr3', 'Ldr5']);
    });

    it('declines a challenge', async () => {
      const stage = competition.stages[0];
      const challenge = await request(server())
        .post(`/stages/${stageId}/challenges`)
        .set('Authorization', `Bearer ${players[4].token}`)
        .send({
          challengerEntryId: entryFor(stage, 'Ldr5'),
          challengedEntryId: entryFor(stage, 'Ldr3'),
        })
        .expect(201);

      const declined = await request(server())
        .post(`/challenges/${challenge.body.id}/respond`)
        .set('Authorization', `Bearer ${players[2].token}`)
        .send({ accept: false })
        .expect(201);
      expect(declined.body.status).toBe('declined');
      expect(declined.body.fixtureId).toBeNull();
    });

    it('blocks the loser from issuing a new challenge during their cooldown window', async () => {
      // From the earlier test, Ldr2 lost to Ldr4 — loserCooldownHours defaults to 48.
      const stage = competition.stages[0];
      const res = await request(server())
        .post(`/stages/${stageId}/challenges`)
        .set('Authorization', `Bearer ${players[1].token}`)
        .send({
          challengerEntryId: entryFor(stage, 'Ldr2'),
          challengedEntryId: entryFor(stage, 'Ldr1'),
        })
        .expect(400);
      expect(res.body.message).toMatch(/cooldown/);
    });

    it('rejects a non-participant reporting a result', async () => {
      const stage = competition.stages[0];
      const challenge = await request(server())
        .post(`/stages/${stageId}/challenges`)
        .set('Authorization', `Bearer ${players[4].token}`)
        .send({
          challengerEntryId: entryFor(stage, 'Ldr5'),
          challengedEntryId: entryFor(stage, 'Ldr4'),
        })
        .expect(201);
      const accepted = await request(server())
        .post(`/challenges/${challenge.body.id}/respond`)
        .set('Authorization', `Bearer ${players[3].token}`)
        .send({ accept: true })
        .expect(201);

      await request(server())
        .post(`/fixtures/${accepted.body.fixtureId}/result`)
        .set('Authorization', `Bearer ${players[0].token}`) // Ldr1 — not in this fixture
        .send({ sets: [{ you: 6, opp: 1 }] })
        .expect(403);
    });
  });

  describe('Bracket', () => {
    it('generates a bye for a non-power-of-2 draw and advances winners round to round through to a champion', async () => {
      const players = await makePlayers(3, 'Brk');
      const competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Bracket',
        formatType: 'bracket',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: {
          seedingMethod: 'organizerManualSeed',
          byePolicy: 'topSeedsFirst',
        },
      });
      const stage = competition.stages[0];

      // 3 entries -> drawSize 4 -> one bye, auto-resolved at seed time.
      const byeFixture = stage.fixtures.find(
        (f: { status: string }) => f.status === 'walkover',
      );
      expect(byeFixture).toBeDefined();

      const round1 = stage.fixtures.filter(
        (f: { round: number }) => f.round === 1 && f.status === 'pending',
      );
      expect(round1).toHaveLength(1);
      const [fixture] = round1;
      const winnerToken =
        fixture.entryAId === entryFor(stage, players[0].name)
          ? players[0].token
          : players[1].token;
      const loserToken =
        winnerToken === players[0].token ? players[1].token : players[0].token;

      await request(server())
        .post(`/fixtures/${fixture.id}/result`)
        .set('Authorization', `Bearer ${winnerToken}`)
        .send({
          sets: [
            { you: 6, opp: 2 },
            { you: 6, opp: 1 },
          ],
        })
        .expect(201);
      await request(server())
        .post(`/fixtures/${fixture.id}/result/confirm`)
        .set('Authorization', `Bearer ${loserToken}`)
        .expect(201);

      const after = await request(server())
        .get(`/competitions/${competition.id}`)
        .expect(200);
      const final = after.body.stages[0].fixtures.find(
        (f: { round: number }) => f.round === 2,
      );
      expect(final.entryAId).not.toBeNull();
      expect(final.entryBId).not.toBeNull();
    });
  });

  describe('Double Elimination', () => {
    it('routes every winners-bracket loser into the losers bracket, produces a grand final, and honors bracketResetOnFinal', async () => {
      const players = await makePlayers(8, 'DE');
      const tokenByUserId = new Map(players.map((p) => [p.userId, p.token]));

      let competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Double Elim',
        formatType: 'bracket',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: {
          variant: 'double',
          seedingMethod: 'organizerManualSeed',
          byePolicy: 'topSeedsFirst',
          bracketResetOnFinal: true,
        },
      });

      const winnersStageId = competition.stages.find(
        (s: { config: { bracketSection?: string } }) =>
          s.config.bracketSection === 'winners',
      ).id;
      const entriesById = new Map(
        competition.stages[0].entries.map(
          (e: { id: string; memberUserIds: string[] }) => [e.id, e],
        ),
      );
      const tokenForEntry = (entryId: string) =>
        tokenByUserId.get(
          (entriesById.get(entryId) as { memberUserIds: string[] })
            .memberUserIds[0],
        )!;

      // Winners bracket: entryA always wins, through to the WB champion
      // (8 entries -> drawSize 8, no byes, 3 rounds).
      for (let round = 1; round <= 3; round++) {
        competition = await getCompetition(competition.id);
        const winnersStage = competition.stages.find(
          (s: { id: string }) => s.id === winnersStageId,
        );
        const roundFixtures = winnersStage.fixtures.filter(
          (f: { round: number; status: string }) =>
            f.round === round && f.status === 'pending',
        );
        for (const fx of roundFixtures) {
          await playAndConfirm(
            fx.id,
            tokenForEntry(fx.entryAId),
            tokenForEntry(fx.entryBId),
          );
        }
      }

      competition = await getCompetition(competition.id);
      const losersStageId = competition.stages.find(
        (s: { config: { bracketSection?: string } }) =>
          s.config.bracketSection === 'losers',
      ).id;
      let losersStage = competition.stages.find(
        (s: { id: string }) => s.id === losersStageId,
      );
      // Standard 8-team double-elim losers bracket: 4 rounds, 2/2/1/1 matches.
      const lbRoundCounts = [1, 2, 3, 4].map(
        (r) =>
          losersStage.fixtures.filter((f: { round: number }) => f.round === r)
            .length,
      );
      expect(lbRoundCounts).toEqual([2, 2, 1, 1]);

      // Play the losers bracket to completion — entryA always wins here too.
      for (let round = 1; round <= 4; round++) {
        competition = await getCompetition(competition.id);
        const stage = competition.stages.find(
          (s: { id: string }) => s.id === losersStageId,
        );
        const roundFixtures = stage.fixtures.filter(
          (f: {
            round: number;
            status: string;
            entryAId: string | null;
            entryBId: string | null;
          }) =>
            f.round === round &&
            f.status === 'pending' &&
            f.entryAId &&
            f.entryBId,
        );
        for (const fx of roundFixtures) {
          await playAndConfirm(
            fx.id,
            tokenForEntry(fx.entryAId),
            tokenForEntry(fx.entryBId),
          );
        }
      }

      // Grand final should now exist: entryA = WB champion, entryB = LB champion.
      competition = await getCompetition(competition.id);
      const finalStage = competition.stages.find(
        (s: { config: { bracketSection?: string } }) =>
          s.config.bracketSection === 'final',
      );
      expect(finalStage).toBeDefined();
      const finalMatch1 = finalStage.fixtures.find(
        (f: { round: number }) => f.round === 1,
      );
      expect(finalMatch1.entryAId).not.toBeNull();
      expect(finalMatch1.entryBId).not.toBeNull();

      // Losers-side (entryB) wins the first final -> with bracketResetOnFinal
      // true, a reset match must be created.
      await playAndConfirm(
        finalMatch1.id,
        tokenForEntry(finalMatch1.entryBId),
        tokenForEntry(finalMatch1.entryAId),
      );

      competition = await getCompetition(competition.id);
      const finalStageAfter = competition.stages.find(
        (s: { id: string }) => s.id === finalStage.id,
      );
      const resetMatch = finalStageAfter.fixtures.find(
        (f: { round: number }) => f.round === 2,
      );
      expect(resetMatch).toBeDefined();
      expect(resetMatch.entryAId).toBe(finalMatch1.entryAId);
      expect(resetMatch.entryBId).toBe(finalMatch1.entryBId);

      // Resolve the reset — the event ends, no further fixture is created.
      await playAndConfirm(
        resetMatch.id,
        tokenForEntry(resetMatch.entryBId),
        tokenForEntry(resetMatch.entryAId),
      );
      competition = await getCompetition(competition.id);
      const finalStageFinal = competition.stages.find(
        (s: { id: string }) => s.id === finalStage.id,
      );
      expect(
        finalStageFinal.fixtures.filter(
          (f: { round: number }) => f.round === 3,
        ),
      ).toHaveLength(0);

      // Routing completeness: every winners-bracket loser (7 total: 4 R1 +
      // 2 R2 + 1 WB-final) appears exactly once among losers-bracket entries.
      const winnersStageFinal = competition.stages.find(
        (s: { id: string }) => s.id === winnersStageId,
      );
      const wbLosers = new Set<string>();
      for (const f of winnersStageFinal.fixtures as {
        status: string;
        result: { winnerEntryId: string } | null;
        entryAId: string | null;
        entryBId: string | null;
      }[]) {
        if (f.status === 'walkover' || !f.result) continue;
        const loserId =
          f.result.winnerEntryId === f.entryAId ? f.entryBId! : f.entryAId!;
        wbLosers.add(loserId);
      }
      expect(wbLosers.size).toBe(7);

      losersStage = competition.stages.find(
        (s: { id: string }) => s.id === losersStageId,
      );
      const lbEntryIds = new Set<string>();
      for (const f of losersStage.fixtures as {
        entryAId: string | null;
        entryBId: string | null;
      }[]) {
        if (f.entryAId) lbEntryIds.add(f.entryAId);
        if (f.entryBId) lbEntryIds.add(f.entryBId);
      }
      for (const loserId of wbLosers) {
        expect(lbEntryIds.has(loserId)).toBe(true);
      }
    });
  });

  describe('Compass', () => {
    it("chains West off exactly East's round-1 losers, and West reaches its own final", async () => {
      const players = await makePlayers(8, 'Cmp');
      const tokenByUserId = new Map(players.map((p) => [p.userId, p.token]));

      let competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Compass',
        formatType: 'bracket',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: {
          variant: 'compass',
          seedingMethod: 'organizerManualSeed',
          byePolicy: 'topSeedsFirst',
          compassDirections: ['East', 'West'],
        },
      });

      const eastStageId = competition.stages.find(
        (s: {
          config: { bracketSection?: string; compassDirection?: string };
        }) =>
          s.config.bracketSection === 'compass' &&
          s.config.compassDirection === 'East',
      ).id;
      const entriesById = new Map(
        competition.stages[0].entries.map(
          (e: { id: string; memberUserIds: string[] }) => [e.id, e],
        ),
      );
      const tokenForEntry = (entryId: string) =>
        tokenByUserId.get(
          (entriesById.get(entryId) as { memberUserIds: string[] })
            .memberUserIds[0],
        )!;

      // Only the configured directions are created — no North/South tile exists.
      expect(
        competition.stages.filter(
          (s: { config: { bracketSection?: string } }) =>
            s.config.bracketSection === 'compass',
        ),
      ).toHaveLength(1); // West doesn't exist yet — created lazily below

      const east = competition.stages.find(
        (s: { id: string }) => s.id === eastStageId,
      );
      const round1 = east.fixtures.filter(
        (f: { round: number; status: string }) =>
          f.round === 1 && f.status === 'pending',
      );
      expect(round1).toHaveLength(4);
      for (const fx of round1) {
        await playAndConfirm(
          fx.id,
          tokenForEntry(fx.entryAId),
          tokenForEntry(fx.entryBId),
        );
      }

      competition = await getCompetition(competition.id);
      const westStage = competition.stages.find(
        (s: {
          config: { bracketSection?: string; compassDirection?: string };
        }) =>
          s.config.bracketSection === 'compass' &&
          s.config.compassDirection === 'West',
      );
      expect(westStage).toBeDefined();

      const westEntryIds = new Set<string>();
      for (const f of westStage.fixtures as {
        entryAId: string | null;
        entryBId: string | null;
      }[]) {
        if (f.entryAId) westEntryIds.add(f.entryAId);
        if (f.entryBId) westEntryIds.add(f.entryBId);
      }
      expect(westEntryIds.size).toBe(4);

      const eastAfter = competition.stages.find(
        (s: { id: string }) => s.id === eastStageId,
      );
      const eastR1Losers = new Set<string>();
      for (const f of eastAfter.fixtures.filter(
        (f: { round: number }) => f.round === 1,
      ) as {
        result: { winnerEntryId: string } | null;
        entryAId: string | null;
        entryBId: string | null;
      }[]) {
        const loserId =
          f.result!.winnerEntryId === f.entryAId ? f.entryBId! : f.entryAId!;
        eastR1Losers.add(loserId);
      }
      expect([...westEntryIds].sort()).toEqual([...eastR1Losers].sort());

      // West (drawSize 4, 2 rounds) reaches its own final.
      const westRound1 = westStage.fixtures.filter(
        (f: { round: number; status: string }) =>
          f.round === 1 && f.status === 'pending',
      );
      expect(westRound1).toHaveLength(2);
      for (const fx of westRound1) {
        await playAndConfirm(
          fx.id,
          tokenForEntry(fx.entryAId),
          tokenForEntry(fx.entryBId),
        );
      }
      competition = await getCompetition(competition.id);
      const westAfter = competition.stages.find(
        (s: { id: string }) => s.id === westStage.id,
      );
      const westFinal = westAfter.fixtures.find(
        (f: { round: number }) => f.round === 2,
      );
      expect(westFinal.entryAId).not.toBeNull();
      expect(westFinal.entryBId).not.toBeNull();
      await playAndConfirm(
        westFinal.id,
        tokenForEntry(westFinal.entryAId),
        tokenForEntry(westFinal.entryBId),
      );
      // West is a standalone bracket — no grand final merges it with East.
      const finalCompetition = await getCompetition(competition.id);
      expect(
        finalCompetition.stages.some(
          (s: { config: { bracketSection?: string } }) =>
            s.config.bracketSection === 'final',
        ),
      ).toBe(false);
    });
  });

  describe('Consolation', () => {
    it('feeds round-1 losers into a single consolation bracket that reaches its own final', async () => {
      const players = await makePlayers(8, 'Cons');
      const tokenByUserId = new Map(players.map((p) => [p.userId, p.token]));

      let competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Consolation',
        formatType: 'bracket',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: {
          variant: 'consolation',
          seedingMethod: 'organizerManualSeed',
          byePolicy: 'topSeedsFirst',
          consolationEntryRounds: [1],
        },
      });

      const mainStageId = competition.stages.find(
        (s: { config: { bracketSection?: string } }) =>
          s.config.bracketSection === 'main',
      ).id;
      const entriesById = new Map(
        competition.stages[0].entries.map(
          (e: { id: string; memberUserIds: string[] }) => [e.id, e],
        ),
      );
      const tokenForEntry = (entryId: string) =>
        tokenByUserId.get(
          (entriesById.get(entryId) as { memberUserIds: string[] })
            .memberUserIds[0],
        )!;

      const backdrawStage = competition.stages.find(
        (s: { config: { bracketSection?: string } }) =>
          s.config.bracketSection === 'backdraw',
      );
      expect(backdrawStage).toBeDefined();
      // consolationEntryRounds: [1] on an 8-draw reduces to a plain bracket: 2 rounds, 2/1 matches.
      expect(
        [1, 2].map(
          (r) =>
            backdrawStage.fixtures.filter(
              (f: { round: number }) => f.round === r,
            ).length,
        ),
      ).toEqual([2, 1]);

      const main = competition.stages.find(
        (s: { id: string }) => s.id === mainStageId,
      );
      const round1 = main.fixtures.filter(
        (f: { round: number; status: string }) =>
          f.round === 1 && f.status === 'pending',
      );
      for (const fx of round1) {
        await playAndConfirm(
          fx.id,
          tokenForEntry(fx.entryAId),
          tokenForEntry(fx.entryBId),
        );
      }

      competition = await getCompetition(competition.id);
      const backdrawAfter = competition.stages.find(
        (s: { id: string }) => s.id === backdrawStage.id,
      );
      const r1 = backdrawAfter.fixtures.filter(
        (f: { round: number }) => f.round === 1,
      );
      expect(
        r1.every(
          (f: { entryAId: string | null; entryBId: string | null }) =>
            f.entryAId && f.entryBId,
        ),
      ).toBe(true);
      for (const fx of r1) {
        await playAndConfirm(
          fx.id,
          tokenForEntry(fx.entryAId),
          tokenForEntry(fx.entryBId),
        );
      }
      competition = await getCompetition(competition.id);
      const backdrawFinal = competition.stages
        .find((s: { id: string }) => s.id === backdrawStage.id)
        .fixtures.find((f: { round: number }) => f.round === 2);
      expect(backdrawFinal.entryAId).not.toBeNull();
      expect(backdrawFinal.entryBId).not.toBeNull();
      await playAndConfirm(
        backdrawFinal.id,
        tokenForEntry(backdrawFinal.entryAId),
        tokenForEntry(backdrawFinal.entryBId),
      );
      const finalCompetition = await getCompetition(competition.id);
      expect(
        finalCompetition.stages.some(
          (s: { config: { bracketSection?: string } }) =>
            s.config.bracketSection === 'final',
        ),
      ).toBe(false); // standalone placement, never merges with the main bracket
    });
  });

  describe('Feed-in', () => {
    it('stages round-1 and round-2 losers into the backdraw at the correct rounds and reaches a final', async () => {
      const players = await makePlayers(8, 'Feed');
      const tokenByUserId = new Map(players.map((p) => [p.userId, p.token]));

      let competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Feed-in',
        formatType: 'bracket',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: {
          variant: 'feedIn',
          seedingMethod: 'organizerManualSeed',
          byePolicy: 'topSeedsFirst',
          feedInRounds: [1, 2],
        },
      });

      const mainStageId = competition.stages.find(
        (s: { config: { bracketSection?: string } }) =>
          s.config.bracketSection === 'main',
      ).id;
      const entriesById = new Map(
        competition.stages[0].entries.map(
          (e: { id: string; memberUserIds: string[] }) => [e.id, e],
        ),
      );
      const tokenForEntry = (entryId: string) =>
        tokenByUserId.get(
          (entriesById.get(entryId) as { memberUserIds: string[] })
            .memberUserIds[0],
        )!;

      const backdrawStage = competition.stages.find(
        (s: { config: { bracketSection?: string } }) =>
          s.config.bracketSection === 'backdraw',
      );
      // feedInRounds [1,2] on an 8-draw: staggered shape 2/2/1 across 3 rounds.
      expect(
        [1, 2, 3].map(
          (r) =>
            backdrawStage.fixtures.filter(
              (f: { round: number }) => f.round === r,
            ).length,
        ),
      ).toEqual([2, 2, 1]);

      // Round 1 of the main bracket (4 matches) — losers seed the backdraw's round 1.
      let main = competition.stages.find(
        (s: { id: string }) => s.id === mainStageId,
      );
      const r1 = main.fixtures.filter(
        (f: { round: number; status: string }) =>
          f.round === 1 && f.status === 'pending',
      );
      for (const fx of r1) {
        await playAndConfirm(
          fx.id,
          tokenForEntry(fx.entryAId),
          tokenForEntry(fx.entryBId),
        );
      }

      competition = await getCompetition(competition.id);
      let backdraw = competition.stages.find(
        (s: { id: string }) => s.id === backdrawStage.id,
      );
      expect(
        backdraw.fixtures
          .filter((f: { round: number }) => f.round === 1)
          .every(
            (f: { entryAId: string | null; entryBId: string | null }) =>
              f.entryAId && f.entryBId,
          ),
      ).toBe(true);
      // Round 2 of the backdraw not yet fillable (main round 2 hasn't played,
      // and backdraw round 1 hasn't been played to feed round 2's slotA either).
      expect(
        backdraw.fixtures
          .filter((f: { round: number }) => f.round === 2)
          .some(
            (f: { entryAId: string | null; entryBId: string | null }) =>
              f.entryAId || f.entryBId,
          ),
      ).toBe(false);

      // Play the backdraw's round 1 — its winners feed round 2's slot A
      // (the survivor side of the staggered drop round).
      for (const fx of backdraw.fixtures.filter(
        (f: { round: number }) => f.round === 1,
      )) {
        await playAndConfirm(
          fx.id,
          tokenForEntry(fx.entryAId),
          tokenForEntry(fx.entryBId),
        );
      }

      // Round 2 of the main bracket (2 matches) — losers seed the backdraw's round 2 (staggered entry, slot B).
      main = competition.stages.find(
        (s: { id: string }) => s.id === mainStageId,
      );
      const r2 = main.fixtures.filter(
        (f: { round: number; status: string }) =>
          f.round === 2 && f.status === 'pending',
      );
      for (const fx of r2) {
        await playAndConfirm(
          fx.id,
          tokenForEntry(fx.entryAId),
          tokenForEntry(fx.entryBId),
        );
      }

      competition = await getCompetition(competition.id);
      backdraw = competition.stages.find(
        (s: { id: string }) => s.id === backdrawStage.id,
      );
      expect(
        backdraw.fixtures
          .filter((f: { round: number }) => f.round === 2)
          .every(
            (f: { entryAId: string | null; entryBId: string | null }) =>
              f.entryAId && f.entryBId,
          ),
      ).toBe(true);

      // Play the backdraw's round 2, then round 3 (its final).
      for (const fx of backdraw.fixtures.filter(
        (f: { round: number }) => f.round === 2,
      )) {
        await playAndConfirm(
          fx.id,
          tokenForEntry(fx.entryAId),
          tokenForEntry(fx.entryBId),
        );
      }
      competition = await getCompetition(competition.id);
      backdraw = competition.stages.find(
        (s: { id: string }) => s.id === backdrawStage.id,
      );
      const final = backdraw.fixtures.find(
        (f: { round: number }) => f.round === 3,
      );
      expect(final.entryAId).not.toBeNull();
      expect(final.entryBId).not.toBeNull();
    });
  });

  describe('Box League cycle rollover', () => {
    it('promotes/relegates between boxes on manual close-cycle, and archives the old cycle', async () => {
      const players = await makePlayers(8, 'Box');
      const tokenByUserId = new Map(players.map((p) => [p.userId, p.token]));

      let competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Box League',
        formatType: 'box',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: {
          boxSize: 4,
          promoteCount: 1,
          relegateCount: 1,
          legs: 'single',
        },
      });

      const boxes = [0, 1].map((boxIndex) =>
        competition.stages.find(
          (s: { config: { boxIndex?: number; cycleNumber?: number } }) =>
            s.config.boxIndex === boxIndex && s.config.cycleNumber === 1,
        ),
      );
      expect(boxes[0].entries).toHaveLength(4);
      expect(boxes[1].entries).toHaveLength(4);

      // Deterministic dominance ranking within each box: lower index in
      // the box's own entry list always wins -> strict rank order 1..4.
      const rankOf: Record<string, number> = {};
      for (const box of boxes) {
        (box.entries as { id: string }[]).forEach((e, i) => {
          rankOf[e.id] = i;
        });
      }
      const tokenForEntry = (entryId: string) => {
        for (const box of boxes) {
          const e = (
            box.entries as { id: string; memberUserIds: string[] }[]
          ).find((x) => x.id === entryId);
          if (e) return tokenByUserId.get(e.memberUserIds[0])!;
        }
        throw new Error('entry not found');
      };

      for (const box of boxes) {
        for (const fx of box.fixtures as {
          id: string;
          entryAId: string;
          entryBId: string;
        }[]) {
          const winnerId =
            rankOf[fx.entryAId] < rankOf[fx.entryBId]
              ? fx.entryAId
              : fx.entryBId;
          const loserId = winnerId === fx.entryAId ? fx.entryBId : fx.entryAId;
          await playAndConfirm(
            fx.id,
            tokenForEntry(winnerId),
            tokenForEntry(loserId),
          );
        }
      }

      // Non-organizer cannot close the cycle.
      await request(server())
        .post(`/competitions/${competition.id}/box-league/close-cycle`)
        .set('Authorization', `Bearer ${players[1].token}`)
        .expect(403);

      // Organizer (competition creator) can.
      await request(server())
        .post(`/competitions/${competition.id}/box-league/close-cycle`)
        .set('Authorization', `Bearer ${players[0].token}`)
        .expect(201);

      competition = await getCompetition(competition.id);
      const cycle1Boxes = competition.stages.filter(
        (s: { config: { boxLeague?: boolean; cycleNumber?: number } }) =>
          s.config.boxLeague && s.config.cycleNumber === 1,
      );
      const cycle2Boxes = competition.stages.filter(
        (s: { config: { boxLeague?: boolean; cycleNumber?: number } }) =>
          s.config.boxLeague && s.config.cycleNumber === 2,
      );
      // Old cycle is archived, not deleted.
      expect(cycle1Boxes).toHaveLength(2);
      expect(cycle2Boxes).toHaveLength(2);

      const newBox0 = cycle2Boxes.find(
        (s: { config: { boxIndex?: number } }) => s.config.boxIndex === 0,
      );
      const newBox1 = cycle2Boxes.find(
        (s: { config: { boxIndex?: number } }) => s.config.boxIndex === 1,
      );

      // Rank-3 (index 3, worst) of box0's original 4 relegates down;
      // rank-0 (index 0, best) of box1's original 4 promotes up. New-cycle
      // Entry rows are copies (different ids — StandingEntry.entryId is
      // globally unique, so a cycle can't reuse the previous cycle's
      // Entry rows), matched here by name (the copy carries it verbatim).
      const box0Names = (
        boxes[0].entries as { id: string; name: string }[]
      ).map((e) => e.name);
      const box1Names = (
        boxes[1].entries as { id: string; name: string }[]
      ).map((e) => e.name);
      const newBox0Names = (newBox0.entries as { name: string }[])
        .map((e) => e.name)
        .sort();
      const newBox1Names = (newBox1.entries as { name: string }[])
        .map((e) => e.name)
        .sort();

      expect(newBox0Names).toEqual(
        [box0Names[0], box0Names[1], box0Names[2], box1Names[0]].sort(),
      );
      expect(newBox1Names).toEqual(
        [box1Names[1], box1Names[2], box1Names[3], box0Names[3]].sort(),
      );
    });
  });

  describe('Round Robin pool', () => {
    it('generates every pairwise fixture and ranks standings by points then set ratio', async () => {
      const players = await makePlayers(4, 'Pool');
      const competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Pool',
        formatType: 'pool',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
      });
      const stage = competition.stages[0];
      expect(stage.fixtures).toHaveLength(6); // C(4,2)

      const idFor = (name: string) => entryFor(stage, name);
      const byToken: Record<string, string> = Object.fromEntries(
        players.map((p) => [p.name, p.token]),
      );

      // Pool1 wins every match; Pool2 beats Pool3 & Pool4; Pool3 beats Pool4.
      const results: [string, string, string][] = [
        ['Pool1', 'Pool2', 'Pool1'],
        ['Pool1', 'Pool3', 'Pool1'],
        ['Pool1', 'Pool4', 'Pool1'],
        ['Pool2', 'Pool3', 'Pool2'],
        ['Pool2', 'Pool4', 'Pool2'],
        ['Pool3', 'Pool4', 'Pool3'],
      ];

      for (const [a, b, winnerName] of results) {
        const fixture = stage.fixtures.find(
          (f: { entryAId: string; entryBId: string }) =>
            (f.entryAId === idFor(a) && f.entryBId === idFor(b)) ||
            (f.entryAId === idFor(b) && f.entryBId === idFor(a)),
        );
        const loserName = winnerName === a ? b : a;
        await request(server())
          .post(`/fixtures/${fixture.id}/result`)
          .set('Authorization', `Bearer ${byToken[winnerName]}`)
          .send({
            sets: [
              { you: 6, opp: 2 },
              { you: 6, opp: 3 },
            ],
          })
          .expect(201);
        await request(server())
          .post(`/fixtures/${fixture.id}/result/confirm`)
          .set('Authorization', `Bearer ${byToken[loserName]}`)
          .expect(201);
      }

      const after = await request(server())
        .get(`/competitions/${competition.id}`)
        .expect(200);
      const entryNames = Object.fromEntries(
        after.body.stages[0].entries.map((e: { id: string; name: string }) => [
          e.id,
          e.name,
        ]),
      );
      const standings = after.body.stages[0].standingEntries.sort(
        (a: { rank: number }, b: { rank: number }) => a.rank - b.rank,
      );
      expect(
        standings.map((s: { entryId: string }) => entryNames[s.entryId]),
      ).toEqual(['Pool1', 'Pool2', 'Pool3', 'Pool4']);
      expect(standings.map((s: { points: number }) => s.points)).toEqual([
        3, 2, 1, 0,
      ]);
    });
  });

  describe('Stage 8.7 — new format families', () => {
    it('League seeds one pool Stage with season fields on its config', async () => {
      const players = await makePlayers(4, 'Lg');
      const competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E League',
        formatType: 'league',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
      });
      expect(competition.stages).toHaveLength(1);
      expect(competition.stages[0].type).toBe('pool');
      expect(competition.stages[0].fixtures).toHaveLength(6); // C(4,2)
      expect(competition.stages[0].config.seasonStartDate).toBeDefined();
      expect(competition.stages[0].config.autoGenerateSchedule).toBe(true);
    });

    it('Box League splits entries into multiple pool Stages (one per box)', async () => {
      const players = await makePlayers(6, 'Box');
      const competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Box League',
        formatType: 'box',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: { boxSize: 3 },
      });
      expect(competition.stages).toHaveLength(2); // 6 entries / boxSize 3
      for (const stage of competition.stages) {
        expect(stage.type).toBe('pool');
        expect(stage.entries).toHaveLength(3);
      }
    });

    it('Team seeds a bracket of ties, each with nested rubber fixtures matching the configured rubbers', async () => {
      const players = await makePlayers(4, 'Tm');
      const competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Team',
        formatType: 'team',
        entries: players.map((p) => ({
          type: 'team',
          memberUserIds: [p.userId],
          name: p.name,
        })),
      });
      const stage = competition.stages[0];
      expect(stage.type).toBe('bracket');
      const ties = stage.fixtures.filter(
        (f: { parentFixtureId: string | null }) => !f.parentFixtureId,
      );
      const rubbers = stage.fixtures.filter(
        (f: { parentFixtureId: string | null }) => f.parentFixtureId,
      );
      // 4 entries -> 2 real round-1 ties, each with 2 singles + 1 doubles = 3 rubbers.
      const realTies = ties.filter(
        (f: { entryAId: string | null; entryBId: string | null }) =>
          f.entryAId && f.entryBId,
      );
      expect(realTies).toHaveLength(2);
      expect(rubbers).toHaveLength(6);
      for (const tie of realTies) {
        const tieRubbers = rubbers.filter(
          (r: { parentFixtureId: string }) => r.parentFixtureId === tie.id,
        );
        expect(tieRubbers).toHaveLength(3);
      }
    });

    it('Challenge Series (ladder variant) applies a cumulative points StandingPolicy instead of position-swap', async () => {
      const players = await makePlayers(3, 'Cs');
      const competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Challenge Series',
        formatType: 'ladder',
        entries: players.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: {
          variant: 'challengeSeries',
          // Deterministic seeding: default 'randomDraw' made this test
          // flaky (Cs2 challenging Cs1 needs Cs2 seeded below Cs1, since
          // challengeReachDown defaults to 0 and randomDraw put them in
          // either order ~50/50) — pre-existing bug, unrelated to stage
          // 8.8's bracket/box-league work, fixed in passing. LadderRules'
          // field is `initialSeeding`, not Bracket's `seedingMethod`.
          initialSeeding: 'organizerManualSeed',
        },
      });
      expect(competition.stages[0].config.variant).toBe('challengeSeries');
      const stageId = competition.stages[0].id;

      const stage = competition.stages[0];
      const challenge = await request(server())
        .post(`/stages/${stageId}/challenges`)
        .set('Authorization', `Bearer ${players[1].token}`)
        .send({
          challengerEntryId: entryFor(stage, 'Cs2'),
          challengedEntryId: entryFor(stage, 'Cs1'),
        })
        .expect(201);
      const accepted = await request(server())
        .post(`/challenges/${challenge.body.id}/respond`)
        .set('Authorization', `Bearer ${players[0].token}`)
        .send({ accept: true })
        .expect(201);
      await request(server())
        .post(`/fixtures/${accepted.body.fixtureId}/result`)
        .set('Authorization', `Bearer ${players[1].token}`)
        .send({
          sets: [
            { you: 6, opp: 2 },
            { you: 6, opp: 3 },
          ],
        })
        .expect(201);
      await request(server())
        .post(`/fixtures/${accepted.body.fixtureId}/result/confirm`)
        .set('Authorization', `Bearer ${players[0].token}`)
        .expect(201);

      const after = await request(server())
        .get(`/competitions/${competition.id}`)
        .expect(200);
      const entryNames = Object.fromEntries(
        after.body.stages[0].entries.map((e: { id: string; name: string }) => [
          e.id,
          e.name,
        ]),
      );
      const standings = after.body.stages[0].standingEntries.sort(
        (a: { rank: number }, b: { rank: number }) => a.rank - b.rank,
      );
      // Cumulative points (default 3/0), not position-swap — Cs2 (winner) leads on points.
      expect(entryNames[standings[0].entryId]).toBe('Cs2');
      expect(standings[0].points).toBe(3);
    });

    it('Custom seeds only stages[0] for real; later stages are placeholders linked by a ProgressionRule', async () => {
      const players = await makePlayers(4, 'Cu');
      const competition = await createCompetition(players[0].token, {
        sportId: 'tennis',
        name: 'E2E Custom',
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
            fromCondition: { type: 'top-n-exit', n: 2 },
          },
        ],
      });
      expect(competition.stages).toHaveLength(2);
      const [pool, bracket] = competition.stages;
      expect(pool.type).toBe('pool');
      expect(pool.entries).toHaveLength(4);
      expect(pool.fixtures.length).toBeGreaterThan(0);
      expect(bracket.type).toBe('bracket');
      expect(bracket.entries).toHaveLength(0);
      expect(bracket.fixtures).toHaveLength(0);
    });
  });

  /**
   * Doubles/Team registration-join extension — RegistrationService.join
   * used to unconditionally create a `type: 'player'` single-person Entry
   * regardless of the competition's own shape. This closes that for
   * `pair`-format competitions (organizer opts in via
   * `registrationConfig.entryFormat: 'pair'`, no schema change) and for
   * real `formatType: 'team'` competitions (roster size read straight off
   * the stage's own already-stored `TeamRules.teamSize` — no new config
   * needed there at all, it's Roadmap V2 config the engine already had).
   */
  describe('Registration — doubles pair / team roster join', () => {
    it('creates a real pair Entry with exactly one validated partner, and blocks every invalid partner choice', async () => {
      const [creator, joiner, partner, stranger] = await makePlayers(
        4,
        `Pair${Date.now()}`,
      );
      const competition = await createCompetition(creator.token, {
        sportId: 'padel',
        name: 'E2E Pair Ladder',
        formatType: 'ladder',
        entries: [],
        registrationConfig: { entryFormat: 'pair' },
      });

      // No partner at all.
      await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${joiner.token}`)
        .send({})
        .expect(400);

      // Two partners for a pair competition (needs exactly one).
      await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${joiner.token}`)
        .send({ partnerUserIds: [partner.userId, stranger.userId] })
        .expect(400);

      // Yourself as your own partner.
      await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${joiner.token}`)
        .send({ partnerUserIds: [joiner.userId] })
        .expect(400);

      // A nonexistent partner.
      await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${joiner.token}`)
        .send({ partnerUserIds: ['00000000-0000-0000-0000-000000000000'] })
        .expect(404);

      const joined = await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${joiner.token}`)
        .send({ partnerUserIds: [partner.userId] })
        .expect(201);
      expect(joined.body.type).toBe('pair');
      expect(new Set(joined.body.memberUserIds)).toEqual(
        new Set([joiner.userId, partner.userId]),
      );

      // A partner already registered elsewhere in this same competition
      // can't be dragged into a second entry.
      await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${stranger.token}`)
        .send({ partnerUserIds: [partner.userId] })
        .expect(409);

      // Real standings reflect the pair as one entry, both members
      // resolvable off it.
      const fetched = await getCompetition(competition.id);
      const pairEntry = fetched.stages[0].entries.find(
        (e: { id: string }) => e.id === joined.body.id,
      );
      expect(pairEntry.type).toBe('pair');
      expect(new Set(pairEntry.memberUserIds)).toEqual(
        new Set([joiner.userId, partner.userId]),
      );
    });

    it("creates a real team Entry sized to the stage's own configured teamSize, and blocks a wrong-size or overlapping roster", async () => {
      const organizer = (await makePlayers(1, `TmOrg${Date.now()}`))[0];
      const [captain, mate1, mate2, extra] = await makePlayers(
        4,
        `TmRoster${Date.now()}`,
      );
      // A real team competition needs at least one bracket-shaped seed
      // entry to exist at creation time (Team's own seeding builds the
      // bracket off the entries given) — one organizer-provided team, then
      // the real roster join under test is the SECOND team, self-service.
      const competition = await createCompetition(organizer.token, {
        sportId: 'tennis',
        name: 'E2E Team Roster Join',
        formatType: 'team',
        entries: [
          {
            type: 'team',
            memberUserIds: [organizer.userId],
            name: 'Seed Team',
          },
        ],
        formatRulesConfig: { teamSize: 3 },
      });

      // Wrong roster size — teamSize:3 needs exactly 2 extra teammates
      // (the caller is the 3rd); bracket the real requirement with 1 and 3.
      await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${captain.token}`)
        .send({ partnerUserIds: [mate1.userId] })
        .expect(400);
      await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${captain.token}`)
        .send({ partnerUserIds: [mate1.userId, mate2.userId, extra.userId] })
        .expect(400);

      const joined = await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${captain.token}`)
        .send({ partnerUserIds: [mate1.userId, mate2.userId] })
        .expect(201);
      expect(joined.body.type).toBe('team');
      expect(new Set(joined.body.memberUserIds)).toEqual(
        new Set([captain.userId, mate1.userId, mate2.userId]),
      );

      // A roster member already on the seed team.
      await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${extra.token}`)
        .send({
          partnerUserIds: [organizer.userId, mate2.userId],
        })
        .expect(409);

      // The real bracket tie between the two teams now exists, with its
      // nested rubbers already created (RegistrationService.backfillEntry's
      // existing teamBracket branch, exercised for real via a genuine
      // self-service join for the first time).
      const fetched = await getCompetition(competition.id);
      const stage = fetched.stages[0];
      const tie = stage.fixtures.find(
        (f: {
          parentFixtureId: string | null;
          entryAId: string | null;
          entryBId: string | null;
        }) => !f.parentFixtureId && f.entryAId && f.entryBId,
      );
      expect(tie).toBeDefined();
      const rubbers = stage.fixtures.filter(
        (f: { parentFixtureId: string | null }) => f.parentFixtureId === tie.id,
      );
      expect(rubbers.length).toBeGreaterThan(0);
    });
  });

  /**
   * Phase 5 (Follow-Only Social Graph) item 4 — real fixture-level
   * result-visibility gating, on top of `assertViewable`'s existing
   * competition-level gate. `assertViewable` already fully covers a
   * private-COMMUNITY competition (organizer/active-member only); this
   * covers the gap it doesn't: a standalone (no-community) or public-
   * community competition is readable by anyone, so an individual
   * PRIVATE-PROFILE participant's own result needs its own gate —
   * `CompetitionsService.redactFixtureResultsForPrivacy` /
   * `ProfileVisibilityService.canViewParticipantResult`.
   */
  describe('Fixture-result privacy gating (Phase 5 item 4)', () => {
    async function makePrivateLadderWithResult() {
      const [a, b] = await makePlayers(2, `Priv${Date.now()}`);
      await request(server())
        .patch('/me')
        .set('Authorization', `Bearer ${a.token}`)
        .send({ profileVisibility: 'private' })
        .expect(200);

      const competition = await createCompetition(a.token, {
        sportId: 'tennis',
        name: 'E2E Privacy Gate Ladder',
        formatType: 'ladder',
        entries: [a, b].map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: { initialSeeding: 'registrationOrder' },
      });
      const stage = competition.stages[0];

      const challenge = await request(server())
        .post(`/stages/${stage.id}/challenges`)
        .set('Authorization', `Bearer ${b.token}`)
        .send({
          challengerEntryId: entryFor(stage, b.name),
          challengedEntryId: entryFor(stage, a.name),
        })
        .expect(201);
      const accepted = await request(server())
        .post(`/challenges/${challenge.body.id}/respond`)
        .set('Authorization', `Bearer ${a.token}`)
        .send({ accept: true })
        .expect(201);
      const fixtureId = accepted.body.fixtureId;

      await playAndConfirm(fixtureId, b.token, a.token);

      return { a, b, competitionId: competition.id as string };
    }

    it('redacts the result from an unrelated stranger (unauthenticated)', async () => {
      const { competitionId } = await makePrivateLadderWithResult();
      const res = await request(server())
        .get(`/competitions/${competitionId}`)
        .expect(200);
      const fixtureWithResult = res.body.stages[0].fixtures.find(
        (f: { status: string }) => f.status === 'played',
      );
      expect(fixtureWithResult.result).toBeNull();
    });

    it('redacts the result from an unrelated stranger (authenticated, no relation)', async () => {
      const { competitionId } = await makePrivateLadderWithResult();
      const stranger = await signUpPlayer(`PrivStranger${Date.now()}`);
      const res = await request(server())
        .get(`/competitions/${competitionId}`)
        .set('Authorization', `Bearer ${stranger.token}`)
        .expect(200);
      const fixtureWithResult = res.body.stages[0].fixtures.find(
        (f: { status: string }) => f.status === 'played',
      );
      expect(fixtureWithResult.result).toBeNull();
    });

    it('never redacts the result from the private-profile participant themself', async () => {
      const { a, competitionId } = await makePrivateLadderWithResult();
      const res = await request(server())
        .get(`/competitions/${competitionId}`)
        .set('Authorization', `Bearer ${a.token}`)
        .expect(200);
      const fixtureWithResult = res.body.stages[0].fixtures.find(
        (f: { status: string }) => f.status === 'played',
      );
      expect(fixtureWithResult.result).not.toBeNull();
    });

    it('unlocks the result for an active Follow of the private participant', async () => {
      const { a, competitionId } = await makePrivateLadderWithResult();
      const follower = await signUpPlayer(`PrivFollower${Date.now()}`);
      const follow = await request(server())
        .post('/follows')
        .set('Authorization', `Bearer ${follower.token}`)
        .send({ followeeType: 'user', followeeId: a.userId })
        .expect(201);
      await request(server())
        .post(`/follows/${follow.body.id}/accept`)
        .set('Authorization', `Bearer ${a.token}`)
        .expect(201);

      const res = await request(server())
        .get(`/competitions/${competitionId}`)
        .set('Authorization', `Bearer ${follower.token}`)
        .expect(200);
      const fixtureWithResult = res.body.stages[0].fixtures.find(
        (f: { status: string }) => f.status === 'played',
      );
      expect(fixtureWithResult.result).not.toBeNull();
    });

    it('unlocks the result for a viewer who shares an active community Membership with the private participant', async () => {
      const manager = await signUpPlayer(`PrivCommMgr${Date.now()}`);
      const community = await request(server())
        .post('/communities')
        .set('Authorization', `Bearer ${manager.token}`)
        .send({
          name: 'Privacy Gate Club',
          sports: ['tennis'],
          joinPolicy: 'open',
        })
        .expect(201);

      const [a, b] = await makePlayers(2, `PrivComm${Date.now()}`);
      const fellowMember = await signUpPlayer(`PrivFellow${Date.now()}`);
      await request(server())
        .patch('/me')
        .set('Authorization', `Bearer ${a.token}`)
        .send({ profileVisibility: 'private' })
        .expect(200);

      for (const p of [a, b, fellowMember]) {
        await request(server())
          .post(`/communities/${community.body.id}/join`)
          .set('Authorization', `Bearer ${p.token}`)
          .expect(201);
      }

      // Rally UX/Product PRD Phase 2 (Community Founder/Admin permissions)
      // — creating a competition under a community now requires
      // manage_competitions there (a real, previously-missing gate this
      // phase fixed); `a` here is a plain joined Member, not the Founder,
      // so the community's own Founder (`manager`) creates it instead —
      // the entries array below still makes `a`/`b` the real participants
      // under test, unaffected by who calls create().
      const competition = await createCompetition(manager.token, {
        sportId: 'tennis',
        name: 'E2E Privacy Gate Community Ladder',
        formatType: 'ladder',
        communityId: community.body.id,
        entries: [a, b].map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: { initialSeeding: 'registrationOrder' },
      });
      const stage = competition.stages[0];
      const challenge = await request(server())
        .post(`/stages/${stage.id}/challenges`)
        .set('Authorization', `Bearer ${b.token}`)
        .send({
          challengerEntryId: entryFor(stage, b.name),
          challengedEntryId: entryFor(stage, a.name),
        })
        .expect(201);
      const accepted = await request(server())
        .post(`/challenges/${challenge.body.id}/respond`)
        .set('Authorization', `Bearer ${a.token}`)
        .send({ accept: true })
        .expect(201);
      await playAndConfirm(accepted.body.fixtureId, b.token, a.token);

      const res = await request(server())
        .get(`/competitions/${competition.id}`)
        .set('Authorization', `Bearer ${fellowMember.token}`)
        .expect(200);
      const fixtureWithResult = res.body.stages[0].fixtures.find(
        (f: { status: string }) => f.status === 'played',
      );
      expect(fixtureWithResult.result).not.toBeNull();
    });
  });
});
