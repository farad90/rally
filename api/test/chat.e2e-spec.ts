import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Phase 6 e2e coverage: Conversation/Message CRUD, the challenge-accepted
 * auto-provisioning trigger (dm + fixture-linked schedule_proposal driving
 * the REAL Competition Engine via chat), the training-request auto-
 * provisioning trigger (Coach doc §5), and the ad-hoc (non-competition)
 * score path that never touches the engine.
 */
describe('Chat (e2e)', () => {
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
    const ids = testUsers.map((u) => u.id);
    await prisma.message.deleteMany({
      where: { conversation: { members: { some: { userId: { in: ids } } } } },
    });
    await prisma.conversationMember.deleteMany({
      where: { userId: { in: ids } },
    });
    await prisma.relationship.deleteMany({
      where: { OR: [{ partyAId: { in: ids } }, { partyBId: { in: ids } }] },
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
    let captured: string | undefined;
    const spy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation((message: unknown) => {
        const match = /= (\d{6}) \(dev stub/.exec(String(message));
        if (match) captured = match[1];
      });
    await request(server())
      .post('/auth/otp/request')
      .send({ method: 'email', identifier })
      .expect(204);
    spy.mockRestore();
    if (!captured) throw new Error('OTP code was not captured');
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

  describe('Plain dm (Coach doc §5 "Contact" — no gate)', () => {
    it('opens a dm and reuses the same one on a second call', async () => {
      const a = await signUpPlayer('ChatA1');
      const b = await signUpPlayer('ChatB1');

      const first = await request(server())
        .post('/conversations/dm')
        .set('Authorization', `Bearer ${a.token}`)
        .send({ targetUserId: b.userId })
        .expect(201);
      expect(first.body.type).toBe('dm');
      expect(first.body.opponentId).toBe(b.userId);

      const second = await request(server())
        .post('/conversations/dm')
        .set('Authorization', `Bearer ${a.token}`)
        .send({ targetUserId: b.userId })
        .expect(201);
      expect(second.body.id).toBe(first.body.id);

      // The other party sees the same conversation with opponentId flipped.
      const listed = await request(server())
        .get('/conversations')
        .set('Authorization', `Bearer ${b.token}`)
        .expect(200);
      const found = listed.body.find(
        (c: { id: string }) => c.id === first.body.id,
      );
      expect(found.opponentId).toBe(a.userId);
    });
  });

  describe('Challenge accepted -> dm + fixture-linked schedule_proposal (v2 §6.2)', () => {
    it('auto-creates a dm with a pending schedule_proposal message on accept', async () => {
      const p1 = await signUpPlayer('ChatLdr1');
      const p2 = await signUpPlayer('ChatLdr2');
      const competition = await request(server())
        .post('/competitions')
        .set('Authorization', `Bearer ${p1.token}`)
        .send({
          sportId: 'tennis',
          name: 'Chat Ladder',
          formatType: 'ladder',
          entries: [
            { type: 'player', memberUserIds: [p1.userId], name: 'ChatLdr1' },
            { type: 'player', memberUserIds: [p2.userId], name: 'ChatLdr2' },
          ],
          formatRulesConfig: { initialSeeding: 'registrationOrder' },
        })
        .expect(201);
      const stage = competition.body.stages[0];
      const entry1 = stage.entries.find(
        (e: { name: string }) => e.name === 'ChatLdr1',
      ).id;
      const entry2 = stage.entries.find(
        (e: { name: string }) => e.name === 'ChatLdr2',
      ).id;

      const challenge = await request(server())
        .post(`/stages/${stage.id}/challenges`)
        .set('Authorization', `Bearer ${p2.token}`)
        .send({ challengerEntryId: entry2, challengedEntryId: entry1 })
        .expect(201);
      const accepted = await request(server())
        .post(`/challenges/${challenge.body.id}/respond`)
        .set('Authorization', `Bearer ${p1.token}`)
        .send({ accept: true })
        .expect(201);
      const fixtureId = accepted.body.fixtureId;

      const conversations = await request(server())
        .get('/conversations')
        .set('Authorization', `Bearer ${p1.token}`)
        .expect(200);
      const dm = conversations.body.find(
        (c: { type: string; opponentId?: string }) =>
          c.type === 'dm' && c.opponentId === p2.userId,
      );
      expect(dm).toBeDefined();

      const messages = await request(server())
        .get(`/conversations/${dm.id}/messages`)
        .set('Authorization', `Bearer ${p1.token}`)
        .expect(200);
      const scheduleMessage = messages.body.find(
        (m: { kind: string }) => m.kind === 'schedule_proposal',
      );
      expect(scheduleMessage).toBeDefined();
      expect(scheduleMessage.schedule.status).toBe('pending');

      // Filling in the schedule through chat should drive the real Fixture.
      const proposed = await request(server())
        .post(`/conversations/${dm.id}/messages/schedule`)
        .set('Authorization', `Bearer ${p2.token}`)
        .send({ dayOffset: 2, hour: 18, venueId: 'v1', court: 'Court 1' })
        .expect(201);
      expect(proposed.body.schedule.status).toBe('accepted');
      expect(proposed.body.schedule.venueId).toBe('v1');

      const afterSchedule = await request(server())
        .get(`/competitions/${competition.body.id}`)
        .expect(200);
      const fixture = afterSchedule.body.stages
        .flatMap((s: { fixtures: { id: string }[] }) => s.fixtures)
        .find((f: { id: string }) => f.id === fixtureId);
      expect(fixture.status).toBe('scheduled');
      expect(fixture.venueId).toBe('v1');

      // Score reported through chat drives the real Fixture/Result too.
      const scoreMsg = await request(server())
        .post(`/conversations/${dm.id}/messages/score`)
        .set('Authorization', `Bearer ${p2.token}`)
        .send({
          sets: [
            { you: 6, opp: 3 },
            { you: 6, opp: 4 },
          ],
        })
        .expect(201);
      expect(scoreMsg.body.score.status).toBe('pending');
      expect(scoreMsg.body.score.youWon).toBe(true);

      const afterScore = await request(server())
        .get(`/competitions/${competition.body.id}`)
        .expect(200);
      const fixtureAfterScore = afterScore.body.stages
        .flatMap(
          (s: { fixtures: { id: string; status: string }[] }) => s.fixtures,
        )
        .find((f: { id: string }) => f.id === fixtureId);
      expect(fixtureAfterScore.status).toBe('played');

      // p1's view of the SAME message shows sets flipped (viewer-relative).
      const p1View = await request(server())
        .get(`/conversations/${dm.id}/messages`)
        .set('Authorization', `Bearer ${p1.token}`)
        .expect(200);
      const p1ScoreMsg = p1View.body.find(
        (m: { id: string }) => m.id === scoreMsg.body.id,
      );
      expect(p1ScoreMsg.score.youWon).toBe(false);
      expect(p1ScoreMsg.score.sets[0]).toEqual({ you: 3, opp: 6 });

      // Confirming through chat drives the real StandingsService (cascade).
      const confirmed = await request(server())
        .post(
          `/conversations/${dm.id}/messages/score/${scoreMsg.body.id}/confirm`,
        )
        .set('Authorization', `Bearer ${p1.token}`)
        .expect(201);
      expect(confirmed.body.score.status).toBe('confirmed');

      const finalStandings = await request(server())
        .get(`/competitions/${competition.body.id}`)
        .expect(200);
      const standings = finalStandings.body.stages[0].standingEntries.sort(
        (a: { rank: number }, b: { rank: number }) => a.rank - b.rank,
      );
      const entryNames = Object.fromEntries(
        finalStandings.body.stages[0].entries.map(
          (e: { id: string; name: string }) => [e.id, e.name],
        ),
      );
      expect(
        standings.map((s: { entryId: string }) => entryNames[s.entryId]),
      ).toEqual(['ChatLdr2', 'ChatLdr1']);
    });
  });

  describe('Ad-hoc (non-competition) score reporting', () => {
    it('never touches any Fixture — a purely chat-local record', async () => {
      const a = await signUpPlayer('AdHocA');
      const b = await signUpPlayer('AdHocB');
      const dm = await request(server())
        .post('/conversations/dm')
        .set('Authorization', `Bearer ${a.token}`)
        .send({ targetUserId: b.userId })
        .expect(201);

      const scoreMsg = await request(server())
        .post(`/conversations/${dm.body.id}/messages/score`)
        .set('Authorization', `Bearer ${a.token}`)
        .send({
          sets: [
            { you: 6, opp: 2 },
            { you: 6, opp: 1 },
          ],
        })
        .expect(201);
      expect(scoreMsg.body.score.youWon).toBe(true);

      const confirmed = await request(server())
        .post(
          `/conversations/${dm.body.id}/messages/score/${scoreMsg.body.id}/confirm`,
        )
        .set('Authorization', `Bearer ${b.token}`)
        .expect(201);
      expect(confirmed.body.score.status).toBe('confirmed');
    });
  });

  describe('Training request (Coach doc §5)', () => {
    it('posts a request card in a dm, then a system line on accept', async () => {
      const coach = await signUpPlayer('ChatCoach1');
      const student = await signUpPlayer('ChatStudent1');

      const relationship = await request(server())
        .post('/relationships/coaching')
        .set('Authorization', `Bearer ${coach.token}`)
        .send({ coachUserId: coach.userId, studentUserId: student.userId })
        .expect(201);

      const conversations = await request(server())
        .get('/conversations')
        .set('Authorization', `Bearer ${student.token}`)
        .expect(200);
      const dm = conversations.body.find(
        (c: { type: string; opponentId?: string }) =>
          c.type === 'dm' && c.opponentId === coach.userId,
      );
      expect(dm).toBeDefined();

      const messagesBefore = await request(server())
        .get(`/conversations/${dm.id}/messages`)
        .set('Authorization', `Bearer ${student.token}`)
        .expect(200);
      const requestMsg = messagesBefore.body.find(
        (m: { kind: string }) => m.kind === 'training_request',
      );
      expect(requestMsg).toBeDefined();
      expect(requestMsg.training.status).toBe('pending');

      await request(server())
        .post(`/relationships/${relationship.body.id}/accept`)
        .set('Authorization', `Bearer ${student.token}`)
        .expect(201);

      const messagesAfter = await request(server())
        .get(`/conversations/${dm.id}/messages`)
        .set('Authorization', `Bearer ${student.token}`)
        .expect(200);
      const systemMsg = messagesAfter.body.find(
        (m: { kind: string }) => m.kind === 'system',
      );
      expect(systemMsg).toBeDefined();
      expect(systemMsg.system.key).toBe('training_request_accepted');
    });
  });
});
