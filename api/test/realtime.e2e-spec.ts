import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { io, Socket } from 'socket.io-client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Roadmap V2 B12 — the realtime gateway is new infra with real failure
 * modes the roadmap itself flagged (auth-over-socket, fan-out). Unlike
 * every other e2e spec here, this one needs the app actually LISTENING on
 * a real port (`app.listen(0)`, not just `app.getHttpServer()` handed to
 * supertest per-request) since socket.io does its own HTTP upgrade
 * handshake against a live server.
 */
describe('Realtime gateway (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let baseUrl: string;
  const createdUserNames: string[] = [];
  const sockets: Socket[] = [];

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
    await app.listen(0);
    baseUrl = await app.getUrl();
    prisma = moduleFixture.get(PrismaService);
  });

  afterEach(() => {
    for (const s of sockets.splice(0)) s.disconnect();
  });

  afterAll(async () => {
    const testUsers = await prisma.user.findMany({
      where: { name: { in: createdUserNames } },
    });
    const ids = testUsers.map((u) => u.id);
    await prisma.message.deleteMany({
      where: { conversation: { members: { some: { userId: { in: ids } } } } },
    });
    await prisma.conversationMember.deleteMany({
      where: { userId: { in: ids } },
    });
    await prisma.notificationEvent.deleteMany({
      where: { userId: { in: ids } },
    });
    await prisma.relationship.deleteMany({
      where: { OR: [{ partyAId: { in: ids } }, { partyBId: { in: ids } }] },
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

  function connectSocket(token?: string): Socket {
    const s = io(baseUrl, {
      auth: token ? { token } : {},
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    sockets.push(s);
    return s;
  }

  function waitFor<T = unknown>(
    socket: Socket,
    event: string,
    ms = 5000,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Timed out waiting for "${event}"`)),
        ms,
      );
      socket.once(event, (payload: T) => {
        clearTimeout(timer);
        resolve(payload);
      });
    });
  }

  describe('Authentication', () => {
    it('accepts a connection with a valid access token', async () => {
      const p = await signUpPlayer('RtAuthOk1');
      const socket = connectSocket(p.token);
      await waitFor(socket, 'connect');
      expect(socket.connected).toBe(true);
    });

    it('disconnects a connection with no token', async () => {
      const socket = connectSocket();
      await waitFor(socket, 'disconnect');
      expect(socket.connected).toBe(false);
    });

    it('disconnects a connection with a garbage token', async () => {
      const socket = connectSocket('not-a-real-token');
      await waitFor(socket, 'disconnect');
      expect(socket.connected).toBe(false);
    });
  });

  describe('Training request (coach doc §5) — one real action fans out both event types', () => {
    it('delivers message:new AND notification:new to the recipient in real time', async () => {
      const coach = await signUpPlayer('RtCoach1');
      const student = await signUpPlayer('RtStudent1');

      // Connect as the RECIPIENT before the triggering action — the coach
      // doc §5 flow notifies the party who did NOT initiate the request.
      const studentSocket = connectSocket(student.token);
      await waitFor(studentSocket, 'connect');

      const nextMessage = waitFor<{
        conversationId: string;
        message: { kind: string };
      }>(studentSocket, 'message:new');
      const nextNotification = waitFor<{ templateKey: string; userId: string }>(
        studentSocket,
        'notification:new',
      );

      await request(server())
        .post('/relationships/coaching')
        .set('Authorization', `Bearer ${coach.token}`)
        .send({ coachUserId: coach.userId, studentUserId: student.userId })
        .expect(201);

      const [messageEvent, notificationEvent] = await Promise.all([
        nextMessage,
        nextNotification,
      ]);

      expect(messageEvent.message.kind).toBe('training_request');
      expect(notificationEvent.templateKey).toBe('notif_training_request');
      expect(notificationEvent.userId).toBe(student.userId);
    });

    it("never delivers a real user's events to a socket authenticated as someone else", async () => {
      const coach = await signUpPlayer('RtCoach2');
      const student = await signUpPlayer('RtStudent2');
      const bystander = await signUpPlayer('RtBystander1');

      const bystanderSocket = connectSocket(bystander.token);
      await waitFor(bystanderSocket, 'connect');
      let leaked = false;
      bystanderSocket.on('notification:new', () => {
        leaked = true;
      });
      bystanderSocket.on('message:new', () => {
        leaked = true;
      });

      await request(server())
        .post('/relationships/coaching')
        .set('Authorization', `Bearer ${coach.token}`)
        .send({ coachUserId: coach.userId, studentUserId: student.userId })
        .expect(201);

      // No good way to prove a negative instantly — give the (already-sent)
      // events a real window to have arrived if the room scoping were
      // broken, then assert none did.
      await new Promise((resolve) => setTimeout(resolve, 1000));
      expect(leaked).toBe(false);
    });
  });
});
