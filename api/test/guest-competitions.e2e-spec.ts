import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Competitions with players who have no account: guest records, link-only
 * visibility, and the organizer running the whole draw themselves.
 */
describe('Guest competitions (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const userIds: string[] = [];
  let organizer: Player;
  let member: Player;
  let stranger: Player;

  interface Player {
    userId: string;
    token: string;
  }
  interface Fixture {
    id: string;
    round: number;
    entryAId: string | null;
    entryBId: string | null;
    status: string;
    result: { winnerEntryId: string; confirmedByUserId: string } | null;
  }
  interface Stage {
    id: string;
    type: string;
    entries: {
      id: string;
      name: string;
      memberUserIds: string[];
      guestPlayerIds: string[];
    }[];
    fixtures: Fixture[];
  }

  const server = () => app.getHttpServer();
  const auth = (p: Player) => ({ Authorization: `Bearer ${p.token}` });

  async function signUp(name: string): Promise<Player> {
    const email = `${name.toLowerCase()}-${Date.now()}@example.com`;
    const otp = await request(server())
      .post('/auth/otp/request')
      .send({ method: 'email', identifier: email })
      .expect(200);
    const res = await request(server())
      .post('/auth/signup')
      .send({
        method: 'email',
        email,
        name,
        password: 'Secret123!',
        code: (otp.body as { devCode: string }).devCode,
      })
      .expect(201);
    userIds.push(res.body.user.id);
    return { userId: res.body.user.id, token: res.body.tokens.accessToken };
  }

  async function create(body: Record<string, unknown>) {
    const res = await request(server())
      .post('/competitions')
      .set(auth(organizer))
      .send({ sportId: 'tennis', ...body })
      .expect(201);
    return res.body as { id: string; listed: boolean; stages: Stage[] };
  }

  async function load(id: string) {
    const res = await request(server()).get(`/competitions/${id}`).expect(200);
    return res.body as { id: string; stages: Stage[] };
  }

  /** Organizer records a straight-sets win for side `a` or `b`. */
  function record(fixtureId: string, winner: 'a' | 'b', loserGames = 2) {
    const set =
      winner === 'a' ? { a: 6, b: loserGames } : { a: loserGames, b: 6 };
    return request(server())
      .post(`/fixtures/${fixtureId}/result/override`)
      .set(auth(organizer))
      .send({ sets: [set, set] });
  }

  /** Plays every ready fixture of a bracket stage until none is left. */
  async function playOut(competitionId: string, stageId: string) {
    for (;;) {
      const stage = (await load(competitionId)).stages.find(
        (s) => s.id === stageId,
      )!;
      const ready = stage.fixtures.find(
        (f) => f.entryAId && f.entryBId && !f.result,
      );
      if (!ready) return stage;
      await record(ready.id, 'a').expect(201);
    }
  }

  /** Every entry reached the draw exactly once and nobody was lost on the
   *  way: each later-round slot is filled by a real previous winner. */
  function expectCompleteBracket(stage: Stage) {
    expect(stage.fixtures.filter((f) => !f.result)).toEqual([]);
    const rounds = Math.max(...stage.fixtures.map((f) => f.round));
    const played = new Set(
      stage.fixtures.flatMap((f) => [f.entryAId, f.entryBId]).filter(Boolean),
    );
    expect(played.size).toBe(stage.entries.length);
    for (let round = 2; round <= rounds; round++) {
      const winners = stage.fixtures
        .filter((f) => f.round === round - 1)
        .map((f) => f.result!.winnerEntryId)
        .sort();
      const slots = stage.fixtures
        .filter((f) => f.round === round)
        .flatMap((f) => [f.entryAId, f.entryBId])
        .sort();
      expect(slots).toEqual(winners);
    }
  }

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
    organizer = await signUp('GuestOrg');
    member = await signUp('GuestMember');
    stranger = await signUp('GuestStranger');
  });

  afterAll(async () => {
    await prisma.competition.deleteMany({
      where: { createdByUserId: { in: userIds } },
    });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  const guestEntry = (name: string, phone?: string) => ({
    type: 'player',
    memberUserIds: [],
    guests: [{ name, phone }],
  });

  it('runs a 5-player knockout with 4 guests, byes included', async () => {
    const competition = await create({
      name: 'Friends Cup',
      formatType: 'bracket',
      entries: [
        { type: 'player', memberUserIds: [member.userId], name: 'Member' },
        guestEntry('Ali', '۰۹۱۲۱۱۱۱۱۱۱'),
        guestEntry('Reza', '0912 222 2222'),
        guestEntry('Sina'),
        guestEntry('Nima'),
      ],
    });

    // link-only by default, and no number anywhere in the public payload
    expect(competition.listed).toBe(false);
    const publicBody = JSON.stringify(await load(competition.id));
    expect(publicBody).not.toContain('+98912');
    expect(publicBody).not.toContain('phone');

    const listFor = async (p?: Player) => {
      const req = request(server()).get('/competitions?q=Friends Cup');
      const res = await (p ? req.set(auth(p)) : req).expect(200);
      return (res.body as { id: string }[]).map((c) => c.id);
    };
    expect(await listFor()).not.toContain(competition.id);
    expect(await listFor(stranger)).not.toContain(competition.id);
    expect(await listFor(organizer)).toContain(competition.id);

    const stage = await playOut(competition.id, competition.stages[0].id);
    expectCompleteBracket(stage);

    // an organizer-recorded match counts in the member's history
    const history = await request(server())
      .get(`/users/${member.userId}/matches`)
      .set(auth(member))
      .expect(200);
    expect((history.body as { items: unknown[] }).items.length).toBeGreaterThan(
      0,
    );
  });

  it('keeps every player in place for other uneven field sizes', async () => {
    for (const size of [3, 6, 7]) {
      const competition = await create({
        name: `Uneven ${size}`,
        formatType: 'bracket',
        entries: Array.from({ length: size }, (_, i) => guestEntry(`P${i}`)),
      });
      expectCompleteBracket(
        await playOut(competition.id, competition.stages[0].id),
      );
    }
  });

  it('lets the organizer correct a winner until the next match is played', async () => {
    const competition = await create({
      name: 'Corrections',
      formatType: 'bracket',
      formatRulesConfig: { seedingMethod: 'registrationOrder' },
      entries: ['A', 'B', 'C', 'D'].map((n) => guestEntry(n)),
    });
    const first = (await load(competition.id)).stages[0].fixtures.filter(
      (f) => f.round === 1,
    );
    await record(first[0].id, 'a').expect(201);
    await request(server())
      .post(`/fixtures/${first[0].id}/result/override`)
      .set(auth(stranger))
      .send({ sets: [{ a: 6, b: 2 }] })
      .expect(403);

    // wrong winner typed: fix it, the final's slot follows
    await record(first[0].id, 'b').expect(201);
    let fixtures = (await load(competition.id)).stages[0].fixtures;
    const final = () => fixtures.find((f) => f.round === 2)!;
    expect([final().entryAId, final().entryBId]).toContain(first[0].entryBId);
    expect([final().entryAId, final().entryBId]).not.toContain(
      first[0].entryAId,
    );

    await record(first[1].id, 'a').expect(201);
    fixtures = (await load(competition.id)).stages[0].fixtures;
    await record(final().id, 'a').expect(201);

    await record(first[0].id, 'a').expect(400); // winner change: too late
    await record(first[0].id, 'b', 4).expect(201); // score only: fine
  });

  it('draws a group stage into a knockout with byes', async () => {
    const competition = await create({
      name: 'Groups',
      formatType: 'pool',
      formatRulesConfig: { variant: 'groupKnockout', numberOfGroups: 3 },
      entries: Array.from({ length: 9 }, (_, i) => guestEntry(`G${i}`)),
    });
    const groupStage = competition.stages[0];
    for (const fixture of groupStage.fixtures) {
      await record(fixture.id, 'a').expect(201);
    }
    const advance = await request(server())
      .post(`/competitions/stages/${groupStage.id}/advance-to-knockout`)
      .set(auth(organizer))
      .send({ advancingPerGroup: 2 })
      .expect(201);

    const knockout = await playOut(competition.id, advance.text);
    expect(knockout.entries).toHaveLength(6);
    expect(knockout.entries.every((e) => e.guestPlayerIds.length === 1)).toBe(
      true,
    );
    expectCompleteBracket(knockout);

    // the knockout was drawn from these results
    await record(groupStage.fixtures[0].id, 'b').expect(400);
  });

  it("keeps each organizer's guest list private and renames flow into draws", async () => {
    const mine = await request(server())
      .get('/guest-players')
      .set(auth(organizer))
      .expect(200);
    const ali = (
      mine.body as { id: string; name: string; phone: string }[]
    ).find((g) => g.name === 'Ali')!;
    expect(ali.phone).toBe('+989121111111');

    await request(server()).get('/guest-players').expect(401);
    const theirs = await request(server())
      .get('/guest-players')
      .set(auth(stranger))
      .expect(200);
    expect(theirs.body).toEqual([]);
    await request(server())
      .patch(`/guest-players/${ali.id}`)
      .set(auth(stranger))
      .send({ name: 'Hacked' })
      .expect(404);

    await request(server())
      .patch(`/guest-players/${ali.id}`)
      .set(auth(organizer))
      .send({ name: 'Ali Karimi' })
      .expect(200);
    expect(
      await prisma.entry.count({ where: { name: 'Ali Karimi' } }),
    ).toBeGreaterThan(0);
    await request(server())
      .delete(`/guest-players/${ali.id}`)
      .set(auth(organizer))
      .expect(409);
  });

  it('refuses guests in a ladder', async () => {
    await request(server())
      .post('/competitions')
      .set(auth(organizer))
      .send({
        sportId: 'tennis',
        name: 'No',
        formatType: 'ladder',
        entries: [guestEntry('X')],
      })
      .expect(400);
  });
});
