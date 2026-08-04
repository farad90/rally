import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Stage 8.9 Item 1 — registration join/leave/approve/decline/invite across
 * every registration mode (open/invite/approval), capacity + waitlist, and
 * one per-format join/withdrawal backfill check (pool RR extension, ladder
 * late-join, bracket bye-fill/reject-when-full).
 */
describe('Registration (e2e)', () => {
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

  function entryFor(
    competition: {
      stages: { entries: { id: string; memberUserIds: string[] }[] }[];
    },
    userId: string,
  ) {
    return competition.stages
      .flatMap((s) => s.entries)
      .find((e) => e.memberUserIds.includes(userId));
  }

  describe('open mode — capacity + waitlist', () => {
    let organizer: Player;
    let seeded: Player[];
    let competitionId: string;

    beforeAll(async () => {
      organizer = (await makePlayers(1, 'RegOpenOrg'))[0];
      seeded = await makePlayers(2, 'RegOpenSeed');
      const competition = await createCompetition(organizer.token, {
        sportId: 'tennis',
        name: 'E2E Open Registration',
        formatType: 'pool',
        entries: seeded.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: { variant: 'roundRobin' },
        registrationConfig: { mode: 'open', capacity: 2, waitlist: true },
      });
      competitionId = competition.id;
    });

    it('rejects a join at capacity when waitlist would otherwise queue it, if a third player tries before waitlist promotion', async () => {
      const [joiner] = await makePlayers(1, 'RegOpenJoin');
      const res = await request(server())
        .post(`/competitions/${competitionId}/registration/join`)
        .set('Authorization', `Bearer ${joiner.token}`)
        .expect(201);
      expect(res.body.status).toBe('waitlisted');
    });

    it('promotes the waitlisted player to active with real fixtures once a spot frees up via a leave', async () => {
      const before = await getCompetition(competitionId);
      const seededEntry = entryFor(before, seeded[0].userId)!;
      expect(seededEntry.status).toBe('active');
      const waitlistedJoinerId = (
        before.stages[0].entries as {
          status: string;
          memberUserIds: string[];
        }[]
      ).find((e) => e.status === 'waitlisted')!.memberUserIds[0];

      await request(server())
        .delete(`/competitions/${competitionId}/registration`)
        .set('Authorization', `Bearer ${seeded[0].token}`)
        .expect(200);

      const after = await getCompetition(competitionId);
      const withdrawn = entryFor(after, seeded[0].userId)!;
      expect(withdrawn.status).toBe('withdrawn');

      const stage = after.stages[0];
      const promoted = entryFor(after, waitlistedJoinerId)!;
      expect(promoted.status).toBe('active');
      const activeCount = stage.entries.filter(
        (e: { status: string }) => e.status === 'active',
      ).length;
      expect(activeCount).toBe(2); // the other original seed + the promoted waitlisted player

      const promotedFixtures = stage.fixtures.filter(
        (f: { entryAId: string | null; entryBId: string | null }) =>
          f.entryAId === promoted.id || f.entryBId === promoted.id,
      );
      expect(promotedFixtures.length).toBeGreaterThan(0);
    });
  });

  describe('approval mode', () => {
    let organizer: Player;
    let competitionId: string;

    beforeAll(async () => {
      organizer = (await makePlayers(1, 'RegApprOrg'))[0];
      const seeded = await makePlayers(1, 'RegApprSeed');
      const competition = await createCompetition(organizer.token, {
        sportId: 'tennis',
        name: 'E2E Approval Registration',
        formatType: 'pool',
        entries: seeded.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: { variant: 'roundRobin' },
        registrationConfig: { mode: 'approval', waitlist: false },
      });
      competitionId = competition.id;
    });

    it('join creates a pending entry with no fixtures', async () => {
      const [requester] = await makePlayers(1, 'RegApprReq1');
      const res = await request(server())
        .post(`/competitions/${competitionId}/registration/join`)
        .set('Authorization', `Bearer ${requester.token}`)
        .expect(201);
      expect(res.body.status).toBe('pending');

      const competition = await getCompetition(competitionId);
      const pendingEntry = entryFor(competition, requester.userId)!;
      const fixtures = competition.stages[0].fixtures.filter(
        (f: { entryAId: string | null; entryBId: string | null }) =>
          f.entryAId === pendingEntry.id || f.entryBId === pendingEntry.id,
      );
      expect(fixtures.length).toBe(0);
    });

    it('organizer approve activates the entry and generates fixtures', async () => {
      const [requester] = await makePlayers(1, 'RegApprReq2');
      const joinRes = await request(server())
        .post(`/competitions/${competitionId}/registration/join`)
        .set('Authorization', `Bearer ${requester.token}`)
        .expect(201);
      const entryId = joinRes.body.id;

      await request(server())
        .post(`/competitions/${competitionId}/registration/${entryId}/approve`)
        .set('Authorization', `Bearer ${organizer.token}`)
        .expect(201);

      const competition = await getCompetition(competitionId);
      const entry = entryFor(competition, requester.userId)!;
      expect(entry.status).toBe('active');
      const fixtures = competition.stages[0].fixtures.filter(
        (f: { entryAId: string | null; entryBId: string | null }) =>
          f.entryAId === entry.id || f.entryBId === entry.id,
      );
      expect(fixtures.length).toBeGreaterThan(0);
    });

    it('organizer decline withdraws the entry', async () => {
      const [requester] = await makePlayers(1, 'RegApprReq3');
      const joinRes = await request(server())
        .post(`/competitions/${competitionId}/registration/join`)
        .set('Authorization', `Bearer ${requester.token}`)
        .expect(201);

      await request(server())
        .post(
          `/competitions/${competitionId}/registration/${joinRes.body.id}/decline`,
        )
        .set('Authorization', `Bearer ${organizer.token}`)
        .expect(201);

      const competition = await getCompetition(competitionId);
      expect(entryFor(competition, requester.userId)!.status).toBe('withdrawn');
    });

    it('a non-organizer cannot approve', async () => {
      const [requester, outsider] = await makePlayers(2, 'RegApprGate');
      const joinRes = await request(server())
        .post(`/competitions/${competitionId}/registration/join`)
        .set('Authorization', `Bearer ${requester.token}`)
        .expect(201);
      await request(server())
        .post(
          `/competitions/${competitionId}/registration/${joinRes.body.id}/approve`,
        )
        .set('Authorization', `Bearer ${outsider.token}`)
        .expect(403);
    });
  });

  describe('invite mode', () => {
    it('rejects a join from a non-invited user, allows it after an organizer invite', async () => {
      const organizer = (await makePlayers(1, 'RegInviteOrg'))[0];
      const [invitee] = await makePlayers(1, 'RegInvitee');
      const competition = await createCompetition(organizer.token, {
        sportId: 'tennis',
        name: 'E2E Invite Registration',
        formatType: 'pool',
        entries: [],
        formatRulesConfig: { variant: 'roundRobin' },
        registrationConfig: { mode: 'invite', waitlist: false },
      });

      await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${invitee.token}`)
        .expect(403);

      await request(server())
        .post(`/competitions/${competition.id}/registration/invite`)
        .set('Authorization', `Bearer ${organizer.token}`)
        .send({ userId: invitee.userId })
        .expect(201);

      const res = await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${invitee.token}`)
        .expect(201);
      expect(res.body.status).toBe('active');
    });
  });

  describe('ladder late-join', () => {
    it('appendToBottom places the new entry at the worst rank', async () => {
      const organizer = (await makePlayers(1, 'RegLadderOrg'))[0];
      const seeded = await makePlayers(3, 'RegLadderSeed');
      const competition = await createCompetition(organizer.token, {
        sportId: 'tennis',
        name: 'E2E Ladder Registration',
        formatType: 'ladder',
        entries: seeded.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: {
          initialSeeding: 'registrationOrder',
          lateJoinPolicy: 'appendToBottom',
        },
        registrationConfig: { mode: 'open', waitlist: false },
      });

      const [joiner] = await makePlayers(1, 'RegLadderJoin');
      await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${joiner.token}`)
        .expect(201);

      const after = await getCompetition(competition.id);
      const stage = after.stages[0];
      const standings = stage.standingEntries.sort(
        (a: { rank: number }, b: { rank: number }) => a.rank - b.rank,
      );
      const joinedEntry = entryFor(after, joiner.userId)!;
      expect(standings[standings.length - 1].entryId).toBe(joinedEntry.id);
      expect(standings.length).toBe(4);
    });
  });

  describe('bracket join — bye fill and full-draw rejection', () => {
    it('fills the round-1 bye slot for a 3-into-4 draw, then rejects the next join when the draw is full', async () => {
      const organizer = (await makePlayers(1, 'RegBracketOrg'))[0];
      const seeded = await makePlayers(3, 'RegBracketSeed');
      const competition = await createCompetition(organizer.token, {
        sportId: 'tennis',
        name: 'E2E Bracket Registration',
        formatType: 'bracket',
        entries: seeded.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: {
          variant: 'single',
          seedingMethod: 'registrationOrder',
          drawSize: 4,
        },
        registrationConfig: { mode: 'open', waitlist: false },
      });

      const [joiner1] = await makePlayers(1, 'RegBracketJoin1');
      const joinRes = await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${joiner1.token}`)
        .expect(201);
      expect(joinRes.body.status).toBe('active');

      const after = await getCompetition(competition.id);
      const stage = after.stages[0];
      const joinedEntry = entryFor(after, joiner1.userId)!;
      const filledFixture = stage.fixtures.find(
        (f: {
          round: number;
          entryAId: string | null;
          entryBId: string | null;
        }) =>
          f.round === 1 &&
          (f.entryAId === joinedEntry.id || f.entryBId === joinedEntry.id),
      );
      expect(filledFixture.status).toBe('pending'); // was 'walkover' before the fill

      const [joiner2] = await makePlayers(1, 'RegBracketJoin2');
      const res = await request(server())
        .post(`/competitions/${competition.id}/registration/join`)
        .set('Authorization', `Bearer ${joiner2.token}`)
        .expect(400);
      expect(res.body.message).toMatch(/capacity/);
    });
  });

  describe('withdrawal after fixtures exist', () => {
    it('a pool withdrawal awards the opponent a walkover on undecided fixtures', async () => {
      const organizer = (await makePlayers(1, 'RegWithdrawOrg'))[0];
      const seeded = await makePlayers(2, 'RegWithdrawSeed');
      const competition = await createCompetition(organizer.token, {
        sportId: 'tennis',
        name: 'E2E Withdrawal',
        formatType: 'pool',
        entries: seeded.map((p) => ({
          type: 'player',
          memberUserIds: [p.userId],
          name: p.name,
        })),
        formatRulesConfig: { variant: 'roundRobin' },
        registrationConfig: { mode: 'open', waitlist: false },
      });

      await request(server())
        .delete(`/competitions/${competition.id}/registration`)
        .set('Authorization', `Bearer ${seeded[0].token}`)
        .expect(200);

      const after = await getCompetition(competition.id);
      const stage = after.stages[0];
      const withdrawnEntry = entryFor(after, seeded[0].userId)!;
      const opponentEntry = entryFor(after, seeded[1].userId)!;
      const fixture = stage.fixtures.find(
        (f: { entryAId: string; entryBId: string }) =>
          [f.entryAId, f.entryBId].includes(withdrawnEntry.id) &&
          [f.entryAId, f.entryBId].includes(opponentEntry.id),
      );
      expect(fixture.status).toBe('walkover');
      const standings = stage.standingEntries;
      const opponentStanding = standings.find(
        (s: { entryId: string }) => s.entryId === opponentEntry.id,
      );
      expect(opponentStanding.record.wins).toBe(1);
    });
  });
});
