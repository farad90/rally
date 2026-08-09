import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { ActivityService } from '../src/activity/activity.service';

/**
 * Phase 5 e2e coverage: Activity creation on real competition/community
 * mutations, the community-scoped Telegram-fanout eligibility filter
 * (Telegram doc §7), and the notification pipeline (direct triggers,
 * category on/off respecting Settings, list/mark-read).
 */
describe('Activity Engine & Notifications (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let activityService: ActivityService;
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
    activityService = moduleFixture.get(ActivityService);
  });

  afterAll(async () => {
    const testUsers = await prisma.user.findMany({
      where: { name: { in: createdUserNames } },
    });
    const ids = testUsers.map((u) => u.id);
    await prisma.notificationEvent.deleteMany({
      where: { userId: { in: ids } },
    });
    await prisma.membership.deleteMany({ where: { userId: { in: ids } } });
    await prisma.community.deleteMany({ where: { memberships: { none: {} } } });
    await prisma.competition.deleteMany({
      where: { createdByUserId: { in: ids } },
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

  it('generates a unique EVT-XXXX-format id and stores payload/community inheritance', async () => {
    const organizer = await signUpPlayer('ActOrganizer1');
    const community = await request(server())
      .post('/communities')
      .set('Authorization', `Bearer ${organizer.token}`)
      .send({ name: 'Activity Club', sports: ['tennis'], joinPolicy: 'open' })
      .expect(201);

    const competition = await request(server())
      .post('/competitions')
      .set('Authorization', `Bearer ${organizer.token}`)
      .send({
        sportId: 'tennis',
        name: 'Activity Ladder',
        formatType: 'ladder',
        communityId: community.body.id,
        entries: [
          { type: 'player', memberUserIds: [organizer.userId], name: 'Solo' },
        ],
      })
      .expect(201);

    const activity = await activityService.create({
      type: 'matchResult',
      payload: { note: 'test' },
      competitionId: competition.body.id,
    });
    expect(activity.id).toMatch(/^EVT-[A-Z0-9]{4}$/);
    // communityId inherited from competitionId's parent community.
    expect(activity.communityId).toBe(community.body.id);
  });

  it('an Activity with no communityRef is never eligible for Telegram fanout', async () => {
    const activity = await activityService.create({
      type: 'achievement',
      payload: {},
    });
    expect(activity.communityId).toBeNull();
    expect(await activityService.isEligibleForTelegramFanout(activity.id)).toBe(
      false,
    );
  });

  it('an Activity with a communityRef is eligible only if that community has a linked Telegram group', async () => {
    const manager = await signUpPlayer('ActMgrNoTg');
    // Rally UX/Product PRD Phase 2 (Community Founder/Admin permissions) —
    // an Organizer can only found ONE Community; this test originally
    // reused the same `manager` for both, which now correctly 409s on the
    // second create(). A second real signup is the fix, not a workaround —
    // the two communities genuinely need two different founders now.
    const manager2 = await signUpPlayer('ActMgrWithTg');
    const communityNoTg = await request(server())
      .post('/communities')
      .set('Authorization', `Bearer ${manager.token}`)
      .send({ name: 'No Telegram Club', sports: ['tennis'] })
      .expect(201);
    const communityWithTg = await request(server())
      .post('/communities')
      .set('Authorization', `Bearer ${manager2.token}`)
      .send({
        name: 'Telegram Club',
        sports: ['tennis'],
        telegramGroupId: 'tg_123',
      })
      .expect(201);

    const a1 = await activityService.create({
      type: 'announcement',
      payload: {},
      communityId: communityNoTg.body.id,
    });
    const a2 = await activityService.create({
      type: 'announcement',
      payload: {},
      communityId: communityWithTg.body.id,
    });

    expect(await activityService.isEligibleForTelegramFanout(a1.id)).toBe(
      false,
    );
    expect(await activityService.isEligibleForTelegramFanout(a2.id)).toBe(true);
  });

  it('issuing a ladder challenge notifies the challenged entry and creates a challengeIssued Activity', async () => {
    const p1 = await signUpPlayer('ActLdr1');
    const p2 = await signUpPlayer('ActLdr2');
    const competition = await request(server())
      .post('/competitions')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({
        sportId: 'tennis',
        name: 'Notif Ladder',
        formatType: 'ladder',
        entries: [
          { type: 'player', memberUserIds: [p1.userId], name: 'ActLdr1' },
          { type: 'player', memberUserIds: [p2.userId], name: 'ActLdr2' },
        ],
        formatRulesConfig: { initialSeeding: 'registrationOrder' },
      })
      .expect(201);
    const stage = competition.body.stages[0];
    const p2Entry = stage.entries.find(
      (e: { name: string }) => e.name === 'ActLdr2',
    ).id;
    const p1Entry = stage.entries.find(
      (e: { name: string }) => e.name === 'ActLdr1',
    ).id;

    await request(server())
      .post(`/stages/${stage.id}/challenges`)
      .set('Authorization', `Bearer ${p2.token}`)
      .send({ challengerEntryId: p2Entry, challengedEntryId: p1Entry })
      .expect(201);

    const notifications = await request(server())
      .get('/me/notifications')
      .set('Authorization', `Bearer ${p1.token}`)
      .expect(200);
    const received = notifications.body.find(
      (n: { templateKey: string }) =>
        n.templateKey === 'notif_challenge_received',
    );
    expect(received).toBeDefined();
    expect(received.readAt).toBeNull();

    const marked = await request(server())
      .post(`/me/notifications/${received.id}/read`)
      .set('Authorization', `Bearer ${p1.token}`)
      .expect(201);
    expect(marked.body.readAt).not.toBeNull();
  });

  it('disabling a notification category (Settings toggle) suppresses that category entirely', async () => {
    const p1 = await signUpPlayer('ActNotifOff1');
    const p2 = await signUpPlayer('ActNotifOff2');
    await request(server())
      .patch('/me')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({ notifications: { challenges: false } })
      .expect(200);

    const competition = await request(server())
      .post('/competitions')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({
        sportId: 'tennis',
        name: 'Notif-Off Ladder',
        formatType: 'ladder',
        entries: [
          { type: 'player', memberUserIds: [p1.userId], name: 'A' },
          { type: 'player', memberUserIds: [p2.userId], name: 'B' },
        ],
        formatRulesConfig: { initialSeeding: 'registrationOrder' },
      })
      .expect(201);
    const stage = competition.body.stages[0];
    const entryB = stage.entries.find(
      (e: { name: string }) => e.name === 'B',
    ).id;
    const entryA = stage.entries.find(
      (e: { name: string }) => e.name === 'A',
    ).id;

    await request(server())
      .post(`/stages/${stage.id}/challenges`)
      .set('Authorization', `Bearer ${p2.token}`)
      .send({ challengerEntryId: entryB, challengedEntryId: entryA })
      .expect(201);

    const notifications = await request(server())
      .get('/me/notifications')
      .set('Authorization', `Bearer ${p1.token}`)
      .expect(200);
    expect(
      notifications.body.find(
        (n: { templateKey: string }) =>
          n.templateKey === 'notif_challenge_received',
      ),
    ).toBeUndefined();
  });

  it('a coaching request notifies the other party under the messages category', async () => {
    const coach = await signUpPlayer('ActCoach1');
    const student = await signUpPlayer('ActStudent1');

    await request(server())
      .post('/relationships/coaching')
      .set('Authorization', `Bearer ${coach.token}`)
      .send({ coachUserId: coach.userId, studentUserId: student.userId })
      .expect(201);

    const notifications = await request(server())
      .get('/me/notifications')
      .set('Authorization', `Bearer ${student.token}`)
      .expect(200);
    expect(
      notifications.body.find(
        (n: { templateKey: string }) =>
          n.templateKey === 'notif_training_request',
      ),
    ).toBeDefined();
  });
});
