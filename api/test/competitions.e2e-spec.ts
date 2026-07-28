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
    if (!captured) throw new Error('OTP request did not return a devCode (non-production only)');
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
    async function playAndConfirm(
      fixtureId: string,
      winnerToken: string,
      loserToken: string,
    ) {
      await request(server())
        .post(`/fixtures/${fixtureId}/result`)
        .set('Authorization', `Bearer ${winnerToken}`)
        .send({ sets: [{ you: 6, opp: 2 }, { you: 6, opp: 1 }] })
        .expect(201);
      await request(server())
        .post(`/fixtures/${fixtureId}/result/confirm`)
        .set('Authorization', `Bearer ${loserToken}`)
        .expect(201);
    }

    async function getCompetition(id: string) {
      const res = await request(server())
        .get(`/competitions/${id}`)
        .expect(200);
      return res.body;
    }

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
        competition.stages[0].entries.map((e: { id: string; memberUserIds: string[] }) => [e.id, e]),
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
        finalStageFinal.fixtures.filter((f: { round: number }) => f.round === 3),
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
        formatRulesConfig: { variant: 'challengeSeries' },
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
        .send({ sets: [{ you: 6, opp: 2 }, { you: 6, opp: 3 }] })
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
});
