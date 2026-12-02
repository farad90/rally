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

  it('leaves an unconfirmed player report out of the table', async () => {
    const competition = await create({
      name: 'Pending report',
      formatType: 'pool',
      formatRulesConfig: { variant: 'roundRobin' },
      entries: [
        { type: 'player', memberUserIds: [member.userId], name: 'Member' },
        guestEntry('First'),
        guestEntry('Second'),
      ],
    });
    const stage = competition.stages[0];
    const memberEntry = stage.entries.find((e) => e.memberUserIds.length)!;
    const mine = stage.fixtures.find((f) =>
      [f.entryAId, f.entryBId].includes(memberEntry.id),
    )!;
    const guestsOnly = stage.fixtures.find(
      (f) => ![f.entryAId, f.entryBId].includes(memberEntry.id),
    )!;
    await request(server())
      .post(`/fixtures/${mine.id}/result`)
      .set(auth(member))
      .send({
        sets: [
          { you: 6, opp: 0 },
          { you: 6, opp: 0 },
        ],
      })
      .expect(201);
    await record(guestsOnly.id, 'a').expect(201);

    const standing = (await load(competition.id)).stages[0] as Stage & {
      standingEntries: { entryId: string; points: number }[];
    };
    expect(
      standing.standingEntries.find((s) => s.entryId === memberEntry.id)!
        .points,
    ).toBe(0);
  });

  it('shows the organizer the result they entered for a private player', async () => {
    await prisma.user.update({
      where: { id: member.userId },
      data: { profileVisibility: 'private' },
    });
    const competition = await create({
      name: 'Private player',
      formatType: 'pool',
      entries: [
        { type: 'player', memberUserIds: [member.userId], name: 'Member' },
        guestEntry('Opponent'),
      ],
    });
    const fixture = competition.stages[0].fixtures[0];
    await record(fixture.id, 'a').expect(201);

    const resultSeenBy = async (p?: Player) => {
      const req = request(server()).get(`/competitions/${competition.id}`);
      const res = await (p ? req.set(auth(p)) : req).expect(200);
      return (res.body as { stages: Stage[] }).stages[0].fixtures[0].result;
    };
    expect(await resultSeenBy(organizer)).not.toBeNull();
    expect(await resultSeenBy(stranger)).toBeNull();
    expect(await resultSeenBy()).toBeNull();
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

    // the knockout was drawn from these results, and only once
    await record(groupStage.fixtures[0].id, 'b').expect(400);
    await request(server())
      .post(`/competitions/stages/${groupStage.id}/advance-to-knockout`)
      .set(auth(organizer))
      .send({ advancingPerGroup: 2 })
      .expect(400);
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

  it('plans an order of play, and shows entries as people without phones', async () => {
    const competition = await create({
      name: 'Mixed doubles',
      formatType: 'pool',
      formatRulesConfig: { variant: 'roundRobin' },
      entries: Array.from({ length: 4 }, (_, i) => ({
        type: 'pair',
        memberUserIds: i === 0 ? [member.userId] : [],
        guests: [
          { name: `Guest${i}A`, phone: `+98912222000${i}` },
          ...(i === 0 ? [] : [{ name: `Guest${i}B` }]),
        ],
      })),
    });

    // each entry lists its people; a guest never carries a phone
    const viewed = await request(server())
      .get(`/competitions/${competition.id}`)
      .expect(200);
    expect(JSON.stringify(viewed.body)).not.toContain('+98912222000');
    const firstEntry = (
      viewed.body as { stages: { entries: { people: unknown[] }[] }[] }
    ).stages[0].entries.find((e) => e.people.length === 2)!;
    expect(firstEntry.people).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ guest: true }),
        expect.objectContaining({ guest: false }),
      ]),
    );

    const [f1, f2, f3] = competition.stages[0].fixtures;
    const plan = (slots: unknown[], courts = ['Court 1', 'Court 2']) =>
      request(server())
        .put(`/competitions/${competition.id}/order-of-play`)
        .set(auth(organizer))
        .send({ courts, matchMinutes: 45, slots });
    const slot = (
      fixtureId: string,
      court: string,
      seq: number,
      kind: string,
      time?: string,
    ) => ({
      fixtureId,
      court,
      day: '2026-12-10',
      seq,
      kind,
      ...(time ? { time } : {}),
    });

    await request(server())
      .put(`/competitions/${competition.id}/order-of-play`)
      .set(auth(stranger))
      .send({ courts: ['A'], matchMinutes: 45, slots: [] })
      .expect(403);
    await plan([slot(f1.id, 'Court 9', 1, 'at', '16:00')]).expect(400);
    await plan([slot(f1.id, 'Court 1', 1, 'after')]).expect(400);
    await plan([slot(f1.id, 'Court 1', 1, 'at')]).expect(400);
    await plan([
      slot(f1.id, 'Court 1', 1, 'at', '16:00'),
      slot(f2.id, 'Court 1', 1, 'at', '17:00'),
    ]).expect(400);

    await plan([
      slot(f1.id, 'Court 1', 1, 'at', '16:00'),
      slot(f2.id, 'Court 2', 1, 'at', '16:00'),
      slot(f3.id, 'Court 1', 2, 'notBefore', '17:00'),
    ]).expect(200);
    const planned = await load(competition.id);
    const slots = new Map(
      planned.stages[0].fixtures.map((f) => [
        f.id,
        (f as unknown as { playSlot: { court: string; time?: string } | null })
          .playSlot,
      ]),
    );
    expect(slots.get(f3.id)).toMatchObject({ court: 'Court 1', time: '17:00' });

    // replacing the plan clears whatever it leaves out
    await plan([slot(f1.id, 'Court 1', 1, 'at', '09:00')]).expect(200);
    const replaced = await load(competition.id);
    const after = replaced.stages[0].fixtures as unknown as {
      id: string;
      playSlot: unknown;
    }[];
    expect(after.find((f) => f.id === f2.id)!.playSlot).toBeNull();
    expect(after.find((f) => f.id === f1.id)!.playSlot).toMatchObject({
      time: '09:00',
    });
  });

  it('plays a qualifying round, then draws the main draw from its winners', async () => {
    const competition = await create({
      name: 'With qualifying',
      formatType: 'bracket',
      formatRulesConfig: { variant: 'single', qualifiers: 2 },
      entries: [
        ...['D1', 'D2'].map((n) => guestEntry(n)),
        ...['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'].map((n) => ({
          ...guestEntry(n),
          qualifying: true,
        })),
      ],
    });
    const qualifying = competition.stages[0];
    // 6 players cut to 2 winners: a draw of 8 played for 2 rounds
    expect(Math.max(...qualifying.fixtures.map((f) => f.round))).toBe(2);
    expect(qualifying.entries).toHaveLength(8);
    const inMatches = new Set(
      qualifying.fixtures.flatMap((f) => [f.entryAId, f.entryBId]),
    );
    expect(qualifying.entries.filter((e) => !inMatches.has(e.id))).toHaveLength(
      2,
    );

    await request(server())
      .post(`/competitions/stages/${qualifying.id}/advance-qualifiers`)
      .set(auth(organizer))
      .expect(400);
    await request(server())
      .post(`/competitions/stages/${qualifying.id}/advance-qualifiers`)
      .set(auth(stranger))
      .expect(403);

    await playOut(competition.id, qualifying.id);
    const main = await request(server())
      .post(`/competitions/stages/${qualifying.id}/advance-qualifiers`)
      .set(auth(organizer))
      .expect(201);

    const drawn = await load(competition.id);
    const mainStage = drawn.stages.find((s) => s.id === main.text)!;
    expect(mainStage.entries).toHaveLength(4);
    // direct entries are the top seeds (their order is a random draw)
    expect(
      mainStage.entries
        .slice(0, 2)
        .map((e) => e.name)
        .sort(),
    ).toEqual(['D1', 'D2']);
    await request(server())
      .post(`/competitions/stages/${qualifying.id}/advance-qualifiers`)
      .set(auth(organizer))
      .expect(400);

    await request(server())
      .post('/competitions')
      .set(auth(organizer))
      .send({
        sportId: 'tennis',
        name: 'Bad',
        formatType: 'bracket',
        formatRulesConfig: { variant: 'single', qualifiers: 3 },
        entries: [
          guestEntry('A'),
          ...['B', 'C', 'D', 'E'].map((n) => ({
            ...guestEntry(n),
            qualifying: true,
          })),
        ],
      })
      .expect(400);
  });

  it('lets the organizer add a photo to a guest, and shows it to everyone', async () => {
    const competition = await create({
      name: 'Photos',
      formatType: 'bracket',
      entries: [guestEntry('PhotoA'), guestEntry('PhotoB')],
    });
    const guestId = (
      await prisma.entry.findFirstOrThrow({
        where: { stageId: competition.stages[0].id, name: 'PhotoA' },
      })
    ).guestPlayerIds as string[];
    const id = guestId[0];
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      'base64',
    );

    await request(server())
      .post(`/guest-players/${id}/avatar`)
      .set(auth(stranger))
      .attach('file', png, { filename: 'a.png', contentType: 'image/png' })
      .expect(404);
    await request(server())
      .post(`/guest-players/${id}/avatar`)
      .set(auth(organizer))
      .attach('file', Buffer.from('hello'), {
        filename: 'a.txt',
        contentType: 'text/plain',
      })
      .expect(415);
    const up = await request(server())
      .post(`/guest-players/${id}/avatar`)
      .set(auth(organizer))
      .attach('file', png, { filename: 'a.png', contentType: 'image/png' })
      .expect(201);
    expect((up.body as { avatarUrl: string }).avatarUrl).toContain(
      '/uploads/avatars/',
    );

    // anyone with the link sees it, and still no phone
    const seen = await load(competition.id);
    const people = (
      seen.stages[0].entries as unknown as {
        people: {
          name: string;
          avatarUrl: string | null;
          guestPlayerId: string;
        }[];
      }[]
    ).flatMap((e) => e.people);
    expect(people.find((p) => p.name === 'PhotoA')!.avatarUrl).toContain(
      '/uploads/avatars/',
    );
    expect(people.find((p) => p.name === 'PhotoB')!.avatarUrl).toBeNull();

    await request(server())
      .delete(`/guest-players/${id}/avatar`)
      .set(auth(organizer))
      .expect(200);
    const gone = await prisma.guestPlayer.findUniqueOrThrow({ where: { id } });
    expect(gone.avatarUrl).toBeNull();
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
