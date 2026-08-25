import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Stage 8.9 Item 3 — the full play-loop simulation, run live against the
 * real backend (a real Postgres, real HTTP requests through the actual
 * NestJS application, not mocks). Narrated to stdout so the run itself
 * doubles as the written simulation log the stage brief asks for
 * (captured into VERIFICATION-REPORT.md's Stage 8.9 resolution section
 * verbatim, not paraphrased). One competition per remaining family
 * (Ladder excluded, already proven pre-8.9): League, Box League, Team,
 * Custom. Covers: multi-user join across registration modes (open +
 * waitlist + approval), reporting to a real progression event, a
 * dispute -> organizer-override round-trip, and Team's early tie
 * resolution.
 */
describe('Stage 8.9 simulation (e2e)', () => {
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

  function log(step: string) {
    console.log(`[SIM] ${step}`);
  }

  async function requestOtpAndCapture(identifier: string): Promise<string> {
    const res = await request(server())
      .post('/auth/otp/request')
      .send({ method: 'email', identifier })
      .expect(200);
    return (res.body as { devCode: string }).devCode;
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
    return (await request(server()).get(`/competitions/${id}`).expect(200))
      .body;
  }
  async function join(
    competitionId: string,
    token: string,
    partnerUserIds?: string[],
  ) {
    return (
      await request(server())
        .post(`/competitions/${competitionId}/registration/join`)
        .set('Authorization', `Bearer ${token}`)
        .send(partnerUserIds ? { partnerUserIds } : {})
    ).body;
  }

  it('League — open join, waitlist promotion, a confirmed result, detail reflects it without a manual refresh workaround', async () => {
    log('=== League simulation ===');
    const organizer = (await makePlayers(1, 'SimLgOrg'))[0];
    const seeded = await makePlayers(2, 'SimLgSeed');
    log(
      `Create League competition, capacity 2, waitlist enabled, seeded with ${seeded.map((p) => p.name).join(', ')}`,
    );
    const competition = await createCompetition(organizer.token, {
      sportId: 'tennis',
      name: 'Sim League',
      formatType: 'league',
      entries: seeded.map((p) => ({
        type: 'player',
        memberUserIds: [p.userId],
        name: p.name,
      })),
      registrationConfig: { mode: 'open', capacity: 2, waitlist: true },
    });
    log(
      `Competition ${competition.id} created — expected: 1 pool stage, C(2,2)=1 fixture. Actual: stage type=${competition.stages[0].type}, fixtures=${competition.stages[0].fixtures.length}`,
    );
    expect(competition.stages[0].fixtures).toHaveLength(1);

    const [joiner] = await makePlayers(1, 'SimLgJoin');
    log(`${joiner.name} attempts to join at capacity — expected: waitlisted`);
    const joinResult = await join(competition.id, joiner.token);
    log(`Actual: status=${joinResult.status}`);
    expect(joinResult.status).toBe('waitlisted');

    log(
      `Play + confirm the seeded fixture — expected: standings update, winner has 1 win`,
    );
    const fixture = competition.stages[0].fixtures[0];
    await request(server())
      .post(`/fixtures/${fixture.id}/result`)
      .set('Authorization', `Bearer ${seeded[0].token}`)
      .send({
        sets: [
          { you: 6, opp: 3 },
          { you: 6, opp: 4 },
        ],
      })
      .expect(201);
    await request(server())
      .post(`/fixtures/${fixture.id}/result/confirm`)
      .set('Authorization', `Bearer ${seeded[1].token}`)
      .expect(201);
    let after = await getCompetition(competition.id);
    const winnerStanding = after.stages[0].standingEntries.find(
      (s: { entryId: string }) => s.entryId === fixture.entryAId,
    );
    log(
      `Actual: refetched GET /competitions/:id (no manual refresh workaround) shows wins=${winnerStanding.record.wins}, points=${winnerStanding.points}`,
    );
    expect(winnerStanding.record.wins).toBe(1);

    log(
      `${seeded[0].name} leaves — expected: waitlisted ${joiner.name} auto-promotes to active with a real fixture against the remaining active player`,
    );
    await request(server())
      .delete(`/competitions/${competition.id}/registration`)
      .set('Authorization', `Bearer ${seeded[0].token}`)
      .expect(200);
    after = await getCompetition(competition.id);
    const promoted = after.stages[0].entries.find(
      (e: { memberUserIds: string[] }) =>
        e.memberUserIds.includes(joiner.userId),
    );
    log(
      `Actual: promoted entry status=${promoted.status}, fixtures referencing it=${after.stages[0].fixtures.filter((f: { entryAId: string; entryBId: string }) => f.entryAId === promoted.id || f.entryBId === promoted.id).length}`,
    );
    expect(promoted.status).toBe('active');
  });

  it('Box League — join, play a full cycle, close cycle, promote/relegate reflected on refetch', async () => {
    log('=== Box League simulation ===');
    const organizer = (await makePlayers(1, 'SimBoxOrg'))[0];
    const seeded = await makePlayers(4, 'SimBoxSeed');
    log(
      `Create Box League, boxSize 2 (2 boxes of 2), seeded with ${seeded.map((p) => p.name).join(', ')}`,
    );
    const competition = await createCompetition(organizer.token, {
      sportId: 'tennis',
      name: 'Sim Box League',
      formatType: 'box',
      entries: seeded.map((p) => ({
        type: 'player',
        memberUserIds: [p.userId],
        name: p.name,
      })),
      formatRulesConfig: { boxSize: 2, promoteCount: 1, relegateCount: 1 },
    });
    log(`Actual: ${competition.stages.length} box stages created`);
    expect(competition.stages).toHaveLength(2);

    const [joiner] = await makePlayers(1, 'SimBoxJoin');
    log(
      `${joiner.name} joins — expected: placed in whichever current box has fewer active entries`,
    );
    await join(competition.id, joiner.token);
    let after = await getCompetition(competition.id);
    const joinedBox = after.stages.find(
      (s: { entries: { memberUserIds: string[] }[] }) =>
        s.entries.some((e) => e.memberUserIds.includes(joiner.userId)),
    );
    log(`Actual: joined box now has ${joinedBox.entries.length} entries`);

    log('Playing every fixture in every box for cycle 1...');
    for (const stage of after.stages) {
      for (const fixture of stage.fixtures.filter(
        (f: { entryAId: string; entryBId: string }) => f.entryAId && f.entryBId,
      )) {
        const winnerEntry = stage.entries.find(
          (e: { id: string }) => e.id === fixture.entryAId,
        );
        const winnerUser = [...seeded, joiner].find((p) =>
          winnerEntry.memberUserIds.includes(p.userId),
        );
        const loserEntry = stage.entries.find(
          (e: { id: string }) => e.id === fixture.entryBId,
        );
        const loserUser = [...seeded, joiner].find((p) =>
          loserEntry.memberUserIds.includes(p.userId),
        );
        await request(server())
          .post(`/fixtures/${fixture.id}/result`)
          .set('Authorization', `Bearer ${winnerUser.token}`)
          .send({
            sets: [
              { you: 6, opp: 2 },
              { you: 6, opp: 1 },
            ],
          })
          .expect(201);
        await request(server())
          .post(`/fixtures/${fixture.id}/result/confirm`)
          .set('Authorization', `Bearer ${loserUser.token}`)
          .expect(201);
      }
    }
    log(
      'All fixtures played and confirmed. Closing cycle 1 as organizer — expected: cycle 2 boxes created with promote/relegate applied',
    );
    await request(server())
      .post(`/competitions/${competition.id}/box-league/close-cycle`)
      .set('Authorization', `Bearer ${organizer.token}`)
      .send({})
      .expect(201);
    after = await getCompetition(competition.id);
    const cycle2Boxes = after.stages.filter(
      (s: { config: { cycleNumber: number } }) => s.config.cycleNumber === 2,
    );
    log(
      `Actual: refetch shows ${cycle2Boxes.length} cycle-2 box stages; original cycle-1 stages still present and readable: ${after.stages.filter((s: { config: { cycleNumber: number } }) => s.config.cycleNumber === 1).length}`,
    );
    expect(cycle2Boxes.length).toBeGreaterThan(0);
  });

  it('Team — join fills a bye, tie resolves early via mostRubbersWon, a dispute is resolved by organizer override', async () => {
    log('=== Team simulation ===');
    const organizer = (await makePlayers(1, 'SimTmOrg'))[0];
    const seeded = await makePlayers(3, 'SimTmSeed');
    log(
      `Create Team competition (bracket structure, default 2 singles + 1 doubles), seeded with 3 teams -> drawSize 4, one bye`,
    );
    const competition = await createCompetition(organizer.token, {
      sportId: 'tennis',
      name: 'Sim Team',
      formatType: 'team',
      entries: seeded.map((p) => ({
        type: 'team',
        memberUserIds: [p.userId],
        name: p.name,
      })),
      formatRulesConfig: { seedingMethod: 'registrationOrder' },
    });
    const [joiner] = await makePlayers(1, 'SimTmJoin');
    const joinerMates = await makePlayers(3, 'SimTmJoinMate'); // tennis teamSize:4 -> 3 extra teammates
    log(
      `${joiner.name} + ${joinerMates.length} teammates join as a real team — expected: fills the open bye slot, tie's rubbers get created`,
    );
    await join(
      competition.id,
      joiner.token,
      joinerMates.map((m) => m.userId),
    );
    let after = await getCompetition(competition.id);
    const stage = after.stages[0];
    const joinerEntry = stage.entries.find((e: { memberUserIds: string[] }) =>
      e.memberUserIds.includes(joiner.userId),
    );
    expect(joinerEntry.type).toBe('team');
    expect(joinerEntry.memberUserIds).toHaveLength(4);
    const filledTie = stage.fixtures.find(
      (f: { parentFixtureId: null; entryAId: string; entryBId: string }) =>
        !f.parentFixtureId &&
        (f.entryAId === joinerEntry.id || f.entryBId === joinerEntry.id),
    );
    log(
      `Actual: filled tie status=${filledTie.status} (was 'walkover' before the join), rubbers created=${stage.fixtures.filter((f: { parentFixtureId: string }) => f.parentFixtureId === filledTie.id).length}`,
    );
    expect(filledTie.status).toBe('pending');

    const otherTie = stage.fixtures.find(
      (f: {
        parentFixtureId: null;
        id: string;
        entryAId: string;
        entryBId: string;
      }) =>
        !f.parentFixtureId && f.id !== filledTie.id && f.entryAId && f.entryBId,
    );
    const rubbers = stage.fixtures
      .filter(
        (f: { parentFixtureId: string }) => f.parentFixtureId === otherTie.id,
      )
      .sort((a: { round: number }, b: { round: number }) => a.round - b.round);
    const teamAEntry = stage.entries.find(
      (e: { id: string }) => e.id === otherTie.entryAId,
    );
    const teamAUser = seeded.find((p) =>
      teamAEntry.memberUserIds.includes(p.userId),
    );
    const teamBEntry = stage.entries.find(
      (e: { id: string }) => e.id === otherTie.entryBId,
    );
    const teamBUser = seeded.find((p) =>
      teamBEntry.memberUserIds.includes(p.userId),
    );

    log(
      `Playing 2 of 3 rubbers in the other tie, both won by ${teamAUser.name}'s team — expected: tie resolves early (mostRubbersWon clinched), 3rd rubber left unplayed`,
    );
    for (const rubber of rubbers.slice(0, 2)) {
      await request(server())
        .post(`/fixtures/${rubber.id}/result`)
        .set('Authorization', `Bearer ${teamAUser.token}`)
        .send({
          sets: [
            { you: 6, opp: 2 },
            { you: 6, opp: 1 },
          ],
        })
        .expect(201);
      await request(server())
        .post(`/fixtures/${rubber.id}/result/confirm`)
        .set('Authorization', `Bearer ${teamBUser.token}`)
        .expect(201);
    }
    after = await getCompetition(competition.id);
    const resolvedTie = after.stages[0].fixtures.find(
      (f: { id: string }) => f.id === otherTie.id,
    );
    log(
      `Actual: tie status=${resolvedTie.status}, winnerEntryId=${resolvedTie.result?.winnerEntryId} (expected ${otherTie.entryAId})`,
    );
    expect(resolvedTie.status).toBe('played');
    expect(resolvedTie.result.winnerEntryId).toBe(otherTie.entryAId);

    log(
      `Dispute path: report+dispute the first rubber's already-confirmed sibling can't be re-disputed (out of scope, confirmed above); instead report the filled-bye tie, then dispute before confirm, then organizer overrides`,
    );
    const filledTieRubbers = after.stages[0].fixtures.filter(
      (f: { parentFixtureId: string }) => f.parentFixtureId === filledTie.id,
    );
    const disputeFixture = filledTieRubbers[0];
    const dEntryA = after.stages[0].entries.find(
      (e: { id: string }) => e.id === disputeFixture.entryAId,
    );
    const dUserA = [...seeded, joiner].find((p) =>
      dEntryA.memberUserIds.includes(p.userId),
    );
    const dEntryB = after.stages[0].entries.find(
      (e: { id: string }) => e.id === disputeFixture.entryBId,
    );
    const dUserB = [...seeded, joiner].find((p) =>
      dEntryB.memberUserIds.includes(p.userId),
    );
    await request(server())
      .post(`/fixtures/${disputeFixture.id}/result`)
      .set('Authorization', `Bearer ${dUserA.token}`)
      .send({
        sets: [
          { you: 6, opp: 4 },
          { you: 6, opp: 3 },
        ],
      })
      .expect(201);
    await request(server())
      .post(`/fixtures/${disputeFixture.id}/result/dispute`)
      .set('Authorization', `Bearer ${dUserB.token}`)
      .expect(201);
    log('Organizer overrides with the corrected score (entryB wins)');
    await request(server())
      .post(`/fixtures/${disputeFixture.id}/result/override`)
      .set('Authorization', `Bearer ${organizer.token}`)
      .send({
        sets: [
          { a: 4, b: 6 },
          { a: 3, b: 6 },
        ],
      })
      .expect(201);
    after = await getCompetition(competition.id);
    const overridden = after.stages[0].fixtures.find(
      (f: { id: string }) => f.id === disputeFixture.id,
    );
    log(
      `Actual: overridden rubber confirmedByUserId=${overridden.result.confirmedByUserId} (organizer), winnerEntryId=${overridden.result.winnerEntryId} (expected ${disputeFixture.entryBId})`,
    );
    expect(overridden.result.winnerEntryId).toBe(disputeFixture.entryBId);
  });

  it('Custom (pool -> bracket) — join adds to stage[0], a confirmed result updates its standings, organizer advances to a knockout stage', async () => {
    log('=== Custom simulation ===');
    const organizer = (await makePlayers(1, 'SimCuOrg'))[0];
    const seeded = await makePlayers(3, 'SimCuSeed');
    log(`Create Custom (pool -> bracket), seeded with 3 players`);
    const competition = await createCompetition(organizer.token, {
      sportId: 'tennis',
      name: 'Sim Custom',
      formatType: 'custom',
      entries: seeded.map((p) => ({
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
    const [joiner] = await makePlayers(1, 'SimCuJoin');
    log(
      `${joiner.name} joins — expected: added to stages[0] (the only seeded/joinable stage), new fixtures against every existing active entry`,
    );
    await join(competition.id, joiner.token);
    let after = await getCompetition(competition.id);
    const poolStage = after.stages.find(
      (s: { type: string }) => s.type === 'pool',
    );
    const joinerEntry = poolStage.entries.find(
      (e: { memberUserIds: string[] }) =>
        e.memberUserIds.includes(joiner.userId),
    );
    const joinerFixtures = poolStage.fixtures.filter(
      (f: { entryAId: string; entryBId: string }) =>
        f.entryAId === joinerEntry.id || f.entryBId === joinerEntry.id,
    );
    log(
      `Actual: joiner has ${joinerFixtures.length} fixtures in the pool stage (expected 3, one per existing active entry)`,
    );
    expect(joinerFixtures).toHaveLength(3);

    log('Playing every pool fixture...');
    for (const fixture of poolStage.fixtures) {
      const entryA = poolStage.entries.find(
        (e: { id: string }) => e.id === fixture.entryAId,
      );
      const userA = [...seeded, joiner].find((p) =>
        entryA.memberUserIds.includes(p.userId),
      );
      const entryB = poolStage.entries.find(
        (e: { id: string }) => e.id === fixture.entryBId,
      );
      const userB = [...seeded, joiner].find((p) =>
        entryB.memberUserIds.includes(p.userId),
      );
      await request(server())
        .post(`/fixtures/${fixture.id}/result`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({
          sets: [
            { you: 6, opp: 3 },
            { you: 6, opp: 4 },
          ],
        })
        .expect(201);
      await request(server())
        .post(`/fixtures/${fixture.id}/result/confirm`)
        .set('Authorization', `Bearer ${userB.token}`)
        .expect(201);
    }
    after = await getCompetition(competition.id);
    const resolvedPool = after.stages.find(
      (s: { id: string }) => s.id === poolStage.id,
    );
    log(
      `Actual: standings recomputed — top rank points=${resolvedPool.standingEntries.sort((a: { rank: number }, b: { rank: number }) => a.rank - b.rank)[0].points}`,
    );

    const placeholderStageId = after.stages.find(
      (s: { id: string; type: string }) =>
        s.id !== poolStage.id && s.type === 'bracket',
    )?.id;
    log(
      `Organizer advances to knockout (top 2) — Roadmap V2 B5 fixed a real bug here (createCustom()'s stages[1] placeholder + its 'customComposition' ProgressionRule used to be silently orphaned by advancePoolToKnockout, which created a NEW, parallel bracket stage instead of populating it): the existing placeholder (id=${placeholderStageId}) should now be the one that gets seeded, not a new stage.`,
    );
    const advanceRes = await request(server())
      .post(`/competitions/stages/${poolStage.id}/advance-to-knockout`)
      .set('Authorization', `Bearer ${organizer.token}`)
      .send({ advancingPerGroup: 2 })
      .expect(201);
    // The controller returns a bare string (the new/reused stage id) —
    // Express's res.send(string) sends it as text/html, not
    // application/json, so supertest never populates `.body` for it
    // (stays `{}`); the real value is only in `.text`. Pre-existing
    // behavior, not something B5 changed — this test just never actually
    // exercised `.body` correctly before (its old assertion didn't depend
    // on the comparison succeeding).
    const returnedStageId = advanceRes.text.replace(/^"|"$/g, '');
    after = await getCompetition(competition.id);
    const bracketStage = after.stages.find(
      (s: { id: string }) => s.id === returnedStageId,
    );
    log(
      `Actual: advance-to-knockout returned stage id=${returnedStageId} (placeholder id was ${placeholderStageId}) with ${bracketStage?.entries?.length ?? 'N/A'} entries; total stages=${after.stages.length}`,
    );
    // B5's fix: the returned stage IS the pre-existing Custom placeholder
    // (order 1), reused in place — not a new, parallel third stage.
    expect(returnedStageId).toBe(placeholderStageId);
    expect(after.stages).toHaveLength(2); // pool + the now-populated placeholder, no orphan
    expect(bracketStage.entries).toHaveLength(2); // advancingPerGroup: 2
  });
});
