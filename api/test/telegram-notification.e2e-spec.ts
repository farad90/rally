import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Queue } from 'bullmq';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { TELEGRAM_NOTIFICATIONS_QUEUE } from '../src/notifications/real-telegram-notifier';

/**
 * Stage 8 deliverable 4 — real Telegram notification delivery via BullMQ.
 * Verifies the actual enqueue against the real Redis instance (not a
 * mocked Queue) — the bot service's worker (bot/src/notification-worker
 * .ts) is what ultimately drains this queue and calls Telegram, out of
 * process from these tests, so this suite's job is confirming the
 * backend side of the handoff: does a real job land on the real queue
 * with the right payload, and only when the recipient has Telegram linked.
 *
 * Run with the bot service's dev worker stopped — if it's running against
 * this same Redis, it will race to consume/complete/fail jobs this suite
 * creates (discovered live: it correctly tried and failed to DM fake
 * `e2e-tg-*` ids, moving those jobs to `failed` and confusing this
 * suite's `getJobs(['waiting','completed'])` scan).
 */
describe('Telegram notification delivery (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let queue: Queue;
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
    queue = new Queue(TELEGRAM_NOTIFICATIONS_QUEUE, {
      connection: {
        host: process.env.REDIS_HOST,
        port: Number(process.env.REDIS_PORT),
      },
    });
    // obliterate (not just drain) — drain only clears waiting/delayed jobs,
    // leaving completed/failed ones behind (e.g. from manual live-testing
    // against the real bot worker sharing this same Redis queue).
    await queue.obliterate({ force: true });
  });

  afterAll(async () => {
    await queue.obliterate({ force: true });
    await queue.close();
    const testUsers = await prisma.user.findMany({
      where: { name: { in: createdUserNames } },
    });
    const ids = testUsers.map((u) => u.id);
    await prisma.notificationEvent.deleteMany({
      where: { userId: { in: ids } },
    });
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

  // Ladder reach is directional (default challengeReachDown: 0) — the
  // recipient must be seeded rank 1 (added first) and the sender rank 2
  // (added second, reaching up), matching me-aggregates.e2e-spec.ts's
  // established pattern. The recipient (rank 1) is who gets
  // notif_challenge_received.
  async function issueChallengeToRecipient(
    recipient: { userId: string; token: string },
    recipientName: string,
    sender: { userId: string; token: string },
    senderName: string,
  ) {
    const competition = await request(server())
      .post('/competitions')
      .set('Authorization', `Bearer ${recipient.token}`)
      .send({
        sportId: 'tennis',
        name: `Telegram Notif Ladder ${Date.now()}`,
        formatType: 'ladder',
        entries: [
          {
            type: 'player',
            memberUserIds: [recipient.userId],
            name: recipientName,
          },
          { type: 'player', memberUserIds: [sender.userId], name: senderName },
        ],
        formatRulesConfig: { initialSeeding: 'registrationOrder' },
      })
      .expect(201);
    const stage = competition.body.stages[0];
    const recipientEntry = stage.entries.find(
      (e: { name: string }) => e.name === recipientName,
    ).id;
    const senderEntry = stage.entries.find(
      (e: { name: string }) => e.name === senderName,
    ).id;
    await request(server())
      .post(`/stages/${stage.id}/challenges`)
      .set('Authorization', `Bearer ${sender.token}`)
      .send({
        challengerEntryId: senderEntry,
        challengedEntryId: recipientEntry,
      })
      .expect(201);
  }

  it('does not enqueue a Telegram job for a recipient with no linked account', async () => {
    const recipient = await signUpPlayer('TgNotifRecipient1');
    const sender = await signUpPlayer('TgNotifSender1');

    await issueChallengeToRecipient(
      recipient,
      'TgNotifRecipient1',
      sender,
      'TgNotifSender1',
    );

    const jobs = await queue.getJobs(['waiting', 'completed']);
    expect(jobs.some((j) => j.data.telegramUserId)).toBe(false);
  });

  it('enqueues a real job with the right payload for a recipient with Telegram linked', async () => {
    const recipient = await signUpPlayer('TgNotifRecipient2');
    const sender = await signUpPlayer('TgNotifSender2');
    const telegramUserId = `e2e-tg-${Date.now()}`;
    await prisma.authMethod.create({
      data: {
        userId: recipient.userId,
        type: 'telegram',
        identifier: telegramUserId,
        verifiedAt: new Date(),
      },
    });

    await issueChallengeToRecipient(
      recipient,
      'TgNotifRecipient2',
      sender,
      'TgNotifSender2',
    );

    const jobs = await queue.getJobs(['waiting', 'completed']);
    const job = jobs.find((j) => j.data.telegramUserId === telegramUserId);
    expect(job).toBeDefined();
    expect(job!.data).toMatchObject({
      telegramUserId,
      templateKey: 'notif_challenge_received',
      locale: 'en',
    });

    // The stored NotificationEvent also honestly reflects the extra channel.
    const notifications = await request(server())
      .get('/me/notifications')
      .set('Authorization', `Bearer ${recipient.token}`)
      .expect(200);
    const event = notifications.body.find(
      (n: { templateKey: string }) =>
        n.templateKey === 'notif_challenge_received',
    );
    expect(event.channels).toEqual(['in_app', 'telegram']);
  });
});
