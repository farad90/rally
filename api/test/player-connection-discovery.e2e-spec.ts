import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Player Connection & Game Discovery v1 (docs/rally-player-connection-
 * discovery-v1.md) — Phase 1 backend e2e coverage against a real Postgres:
 * PartnerRequest venue/city + purpose + withdraw/remove/cancel, the
 * friendly_match_proposal invite lifecycle, the ad-hoc score-confirm ->
 * real matchResult Activity emission (§8.2's one addition to
 * reportAdHocMatch), threaded comment replies (§14.6), and Trust & Reviews
 * eligibility (§11).
 */
describe('Player Connection & Game Discovery v1 (e2e)', () => {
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
    await prisma.review.deleteMany({
      where: {
        OR: [{ reviewerUserId: { in: ids } }, { reviewedUserId: { in: ids } }],
      },
    });
    await prisma.comment.deleteMany({
      where: { authorId: { in: ids } },
    });
    await prisma.message.deleteMany({
      where: { conversation: { members: { some: { userId: { in: ids } } } } },
    });
    await prisma.conversationMember.deleteMany({
      where: { userId: { in: ids } },
    });
    await prisma.partnerRequest.deleteMany({
      where: { creatorUserId: { in: ids } },
    });
    // Friendly Match matchResult Activities aren't cleaned up here, same
    // as chat.e2e-spec.ts's own ladder-Fixture matchResult Activities —
    // Activity rows aren't FK-tied to a User, so there's nothing unsafe
    // about leaving them (matches this suite's existing precedent).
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
    if (!captured) {
      throw new Error(
        'OTP request did not return a devCode (non-production only)',
      );
    }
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

  describe('PartnerRequest — §9', () => {
    it('rejects a request with neither a venue nor a city', async () => {
      const creator = await signUpPlayer('PRNoLocation');
      await request(server())
        .post('/partner-requests')
        .set('Authorization', `Bearer ${creator.token}`)
        .send({
          sportId: 'tennis',
          levelMin: 3,
          levelMax: 4,
          scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
          format: 'doubles',
          playersNeeded: 1,
        })
        .expect(400);
    });

    it('creates with a city-only fallback, applies/accepts, then withdraw reopens and unwinds the group chat', async () => {
      const creator = await signUpPlayer('PRCreator1');
      const applicant = await signUpPlayer('PRApplicant1');

      const created = await request(server())
        .post('/partner-requests')
        .set('Authorization', `Bearer ${creator.token}`)
        .send({
          sportId: 'tennis',
          purpose: 'practiceRally',
          levelMin: 3,
          levelMax: 4,
          scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
          city: 'Tehran',
          format: 'mixedDoubles',
          playersNeeded: 1,
        })
        .expect(201);
      expect(created.body.purpose).toBe('practiceRally');
      expect(created.body.city).toBe('Tehran');
      expect(created.body.venueId).toBeNull();
      expect(created.body.status).toBe('open');

      await request(server())
        .post(`/partner-requests/${created.body.id}/apply`)
        .set('Authorization', `Bearer ${applicant.token}`)
        .expect(201);

      const accepted = await request(server())
        .post(`/partner-requests/${created.body.id}/accept/${applicant.userId}`)
        .set('Authorization', `Bearer ${creator.token}`)
        .expect(201);
      expect(accepted.body.status).toBe('filled');

      // A real group Conversation was provisioned (§9.5, already-built).
      const creatorConvos = await request(server())
        .get('/conversations')
        .set('Authorization', `Bearer ${creator.token}`)
        .expect(200);
      const group = creatorConvos.body.find(
        (c: { type: string }) => c.type === 'group',
      );
      expect(group).toBeDefined();

      // §9.2 — the applicant withdraws; the request reopens (§13 default)
      // and their group-chat membership is unwound.
      const withdrawn = await request(server())
        .post(`/partner-requests/${created.body.id}/withdraw`)
        .set('Authorization', `Bearer ${applicant.token}`)
        .expect(201);
      expect(withdrawn.body.status).toBe('open');
      expect(withdrawn.body.accepted).toHaveLength(0);

      const applicantConvos = await request(server())
        .get('/conversations')
        .set('Authorization', `Bearer ${applicant.token}`)
        .expect(200);
      expect(
        applicantConvos.body.find((c: { id: string }) => c.id === group.id),
      ).toBeUndefined();

      const groupMessages = await request(server())
        .get(`/conversations/${group.id}/messages`)
        .set('Authorization', `Bearer ${creator.token}`)
        .expect(200);
      const withdrewLine = groupMessages.body.items.find(
        (m: { kind: string; system?: { key: string } }) =>
          m.kind === 'system' &&
          m.system?.key === 'partner_participant_withdrew',
      );
      expect(withdrewLine).toBeDefined();
    });

    it('lets the creator remove an accepted participant and cancel the request outright', async () => {
      const creator = await signUpPlayer('PRCreator2');
      const applicant = await signUpPlayer('PRApplicant2');

      const created = await request(server())
        .post('/partner-requests')
        .set('Authorization', `Bearer ${creator.token}`)
        .send({
          sportId: 'padel',
          levelMin: 2,
          levelMax: 3,
          scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
          city: 'Shiraz',
          format: 'singles',
          playersNeeded: 1,
        })
        .expect(201);
      await request(server())
        .post(`/partner-requests/${created.body.id}/apply`)
        .set('Authorization', `Bearer ${applicant.token}`)
        .expect(201);
      await request(server())
        .post(`/partner-requests/${created.body.id}/accept/${applicant.userId}`)
        .set('Authorization', `Bearer ${creator.token}`)
        .expect(201);

      // A non-creator cannot remove.
      await request(server())
        .post(`/partner-requests/${created.body.id}/remove/${applicant.userId}`)
        .set('Authorization', `Bearer ${applicant.token}`)
        .expect(403);

      const removed = await request(server())
        .post(`/partner-requests/${created.body.id}/remove/${applicant.userId}`)
        .set('Authorization', `Bearer ${creator.token}`)
        .expect(201);
      expect(removed.body.status).toBe('open');
      expect(removed.body.accepted).toHaveLength(0);

      const cancelled = await request(server())
        .post(`/partner-requests/${created.body.id}/cancel`)
        .set('Authorization', `Bearer ${creator.token}`)
        .expect(201);
      expect(cancelled.body.status).toBe('cancelled');

      // Idempotent.
      await request(server())
        .post(`/partner-requests/${created.body.id}/cancel`)
        .set('Authorization', `Bearer ${creator.token}`)
        .expect(201);
    });
  });

  describe('Friendly Match — §8', () => {
    it('proposes, gets declined, then a fresh accepted invite leads to a reportable+confirmable match that publishes a real matchResult Activity', async () => {
      const a = await signUpPlayer('FriendlyA1');
      const b = await signUpPlayer('FriendlyB1');
      const dm = await request(server())
        .post('/conversations/dm')
        .set('Authorization', `Bearer ${a.token}`)
        .send({ targetUserId: b.userId })
        .expect(201);

      // The proposer cannot respond to their own invite.
      const proposed1 = await request(server())
        .post(`/conversations/${dm.body.id}/messages/friendly-match`)
        .set('Authorization', `Bearer ${a.token}`)
        .send({ format: 'singles', acceptanceDeadlineHours: 24 })
        .expect(201);
      expect(proposed1.body.friendlyMatch.status).toBe('pending');
      await request(server())
        .post(
          `/conversations/${dm.body.id}/messages/friendly-match/${proposed1.body.id}/accept`,
        )
        .set('Authorization', `Bearer ${a.token}`)
        .expect(403);

      const declined = await request(server())
        .post(
          `/conversations/${dm.body.id}/messages/friendly-match/${proposed1.body.id}/decline`,
        )
        .set('Authorization', `Bearer ${b.token}`)
        .expect(201);
      expect(declined.body.friendlyMatch.status).toBe('declined');

      // Can't respond twice to the same (already-resolved) invite.
      await request(server())
        .post(
          `/conversations/${dm.body.id}/messages/friendly-match/${proposed1.body.id}/accept`,
        )
        .set('Authorization', `Bearer ${b.token}`)
        .expect(400);

      const aPartner = await signUpPlayer('FriendlyA1Partner');
      const bPartner = await signUpPlayer('FriendlyB1Partner');
      const proposed2 = await request(server())
        .post(`/conversations/${dm.body.id}/messages/friendly-match`)
        .set('Authorization', `Bearer ${a.token}`)
        .send({
          format: 'doubles',
          acceptanceDeadlineHours: 24,
          partnerUserId: aPartner.userId,
        })
        .expect(201);
      const acceptedInvite = await request(server())
        .post(
          `/conversations/${dm.body.id}/messages/friendly-match/${proposed2.body.id}/accept`,
        )
        .set('Authorization', `Bearer ${b.token}`)
        .send({ partnerUserId: bPartner.userId })
        .expect(201);
      expect(acceptedInvite.body.friendlyMatch.status).toBe('accepted');

      // §8.2 — existing reportAdHocMatch flow, unchanged, still never
      // creates a Fixture.
      const scoreMsg = await request(server())
        .post(`/conversations/${dm.body.id}/messages/score`)
        .set('Authorization', `Bearer ${a.token}`)
        .send({
          sets: [
            { you: 6, opp: 2 },
            { you: 6, opp: 3 },
          ],
        })
        .expect(201);
      expect(scoreMsg.body.score.youWon).toBe(true);

      // The one real addition — confirming now also emits a matchResult
      // Activity, visible in both players' feeds.
      await request(server())
        .post(
          `/conversations/${dm.body.id}/messages/score/${scoreMsg.body.id}/confirm`,
        )
        .set('Authorization', `Bearer ${b.token}`)
        .expect(201);

      const feedA = await request(server())
        .get('/activities')
        .set('Authorization', `Bearer ${a.token}`)
        .expect(200);
      const cardA = feedA.body.items.find(
        (i: { type: string; winner?: { userId: string } }) =>
          i.type === 'matchResult' && i.winner?.userId === a.userId,
      );
      expect(cardA).toBeDefined();
      expect(cardA.loser.userId).toBe(b.userId);
      expect(cardA.sets[0]).toEqual({ a: 6, b: 2 });
      // The latest friendly_match_proposal in this conversation was the
      // doubles one (proposed2, accepted with both partners) — confirming
      // an ad-hoc score after it should attribute the result's winner/loser
      // PARTNERS too, not just the two reporter/opponent DM members.
      expect(cardA.winnerPartner.userId).toBe(aPartner.userId);
      expect(cardA.loserPartner.userId).toBe(bPartner.userId);

      // Every one of the 4 real players — both organizers and both
      // partners — sees the match in their own feed and can review their
      // real opposite-side opponents (not their own partner).
      const feedAPartner = await request(server())
        .get('/activities')
        .set('Authorization', `Bearer ${aPartner.token}`)
        .expect(200);
      expect(
        feedAPartner.body.items.find(
          (i: { id: string }) => i.id === (cardA as { id: string }).id,
        ),
      ).toBeDefined();
      await request(server())
        .post('/reviews')
        .set('Authorization', `Bearer ${aPartner.token}`)
        .send({
          reviewedUserId: b.userId,
          matchRef: cardA.id,
          matchRefType: 'activity',
          sportsmanship: 5,
          communication: 5,
          punctuality: 5,
          overall: 5,
          wouldPlayAgain: true,
        })
        .expect(201);
      // A doubles player cannot "review" their own partner.
      await request(server())
        .post('/reviews')
        .set('Authorization', `Bearer ${a.token}`)
        .send({
          reviewedUserId: aPartner.userId,
          matchRef: cardA.id,
          matchRefType: 'activity',
          sportsmanship: 5,
          communication: 5,
          punctuality: 5,
          overall: 5,
          wouldPlayAgain: true,
        })
        .expect(403);

      const feedB = await request(server())
        .get('/activities')
        .set('Authorization', `Bearer ${b.token}`)
        .expect(200);
      expect(
        feedB.body.items.find(
          (i: { id: string }) => i.id === (cardA as { id: string }).id,
        ),
      ).toBeDefined();

      // Stash for the Reviews describe block below.
      (globalThis as Record<string, unknown>).__friendlyMatchActivityId =
        cardA.id;
      (globalThis as Record<string, unknown>).__friendlyMatchWinnerToken =
        a.token;
      (globalThis as Record<string, unknown>).__friendlyMatchWinnerId =
        a.userId;
      (globalThis as Record<string, unknown>).__friendlyMatchLoserToken =
        b.token;
      (globalThis as Record<string, unknown>).__friendlyMatchLoserId = b.userId;
    });

    it('auto-rejects a lazily-detected expired invite on respond', async () => {
      const a = await signUpPlayer('FriendlyExpiredA');
      const b = await signUpPlayer('FriendlyExpiredB');
      const dm = await request(server())
        .post('/conversations/dm')
        .set('Authorization', `Bearer ${a.token}`)
        .send({ targetUserId: b.userId })
        .expect(201);
      const proposed = await request(server())
        .post(`/conversations/${dm.body.id}/messages/friendly-match`)
        .set('Authorization', `Bearer ${a.token}`)
        .send({ format: 'singles', acceptanceDeadlineHours: 1 })
        .expect(201);

      // Force the deadline into the past directly (the real sweep would
      // do this on its own 15-minute cadence — this proves respond's own
      // lazy-expiry guard independently of waiting for it).
      await prisma.message.update({
        where: { id: proposed.body.id },
        data: {
          payload: {
            ...(proposed.body.friendlyMatch as Record<string, unknown>),
            respondBy: new Date(Date.now() - 1000).toISOString(),
          },
        },
      });

      await request(server())
        .post(
          `/conversations/${dm.body.id}/messages/friendly-match/${proposed.body.id}/accept`,
        )
        .set('Authorization', `Bearer ${b.token}`)
        .expect(400);

      const messages = await request(server())
        .get(`/conversations/${dm.body.id}/messages`)
        .set('Authorization', `Bearer ${a.token}`)
        .expect(200);
      const stored = messages.body.items.find(
        (m: { id: string }) => m.id === proposed.body.id,
      );
      expect(stored.friendlyMatch.status).toBe('expired');
    });

    it('validates the doubles partner at every step — required, real, and never someone already on either side', async () => {
      const a = await signUpPlayer('FriendlyDblA');
      const b = await signUpPlayer('FriendlyDblB');
      const aPartner = await signUpPlayer('FriendlyDblAPartner');
      const bPartner = await signUpPlayer('FriendlyDblBPartner');
      const dm = await request(server())
        .post('/conversations/dm')
        .set('Authorization', `Bearer ${a.token}`)
        .send({ targetUserId: b.userId })
        .expect(201);

      // Proposing doubles with no partner at all — rejected by the DTO
      // itself (ValidateIf), never reaches the service.
      await request(server())
        .post(`/conversations/${dm.body.id}/messages/friendly-match`)
        .set('Authorization', `Bearer ${a.token}`)
        .send({ format: 'doubles', acceptanceDeadlineHours: 24 })
        .expect(400);

      // Can't name yourself as your own partner.
      await request(server())
        .post(`/conversations/${dm.body.id}/messages/friendly-match`)
        .set('Authorization', `Bearer ${a.token}`)
        .send({
          format: 'doubles',
          acceptanceDeadlineHours: 24,
          partnerUserId: a.userId,
        })
        .expect(400);

      // Can't name the DM's other member (your opponent) as your partner.
      await request(server())
        .post(`/conversations/${dm.body.id}/messages/friendly-match`)
        .set('Authorization', `Bearer ${a.token}`)
        .send({
          format: 'doubles',
          acceptanceDeadlineHours: 24,
          partnerUserId: b.userId,
        })
        .expect(400);

      // A nonexistent partner id.
      await request(server())
        .post(`/conversations/${dm.body.id}/messages/friendly-match`)
        .set('Authorization', `Bearer ${a.token}`)
        .send({
          format: 'doubles',
          acceptanceDeadlineHours: 24,
          partnerUserId: '00000000-0000-0000-0000-000000000000',
        })
        .expect(404);

      const proposed = await request(server())
        .post(`/conversations/${dm.body.id}/messages/friendly-match`)
        .set('Authorization', `Bearer ${a.token}`)
        .send({
          format: 'doubles',
          acceptanceDeadlineHours: 24,
          partnerUserId: aPartner.userId,
        })
        .expect(201);
      expect(proposed.body.friendlyMatch.proposerPartnerUserId).toBe(
        aPartner.userId,
      );

      // Accepting with no partner at all.
      await request(server())
        .post(
          `/conversations/${dm.body.id}/messages/friendly-match/${proposed.body.id}/accept`,
        )
        .set('Authorization', `Bearer ${b.token}`)
        .expect(400);

      // Accepting by naming the proposer's own partner (already taken).
      await request(server())
        .post(
          `/conversations/${dm.body.id}/messages/friendly-match/${proposed.body.id}/accept`,
        )
        .set('Authorization', `Bearer ${b.token}`)
        .send({ partnerUserId: aPartner.userId })
        .expect(400);

      // Accepting by naming yourself.
      await request(server())
        .post(
          `/conversations/${dm.body.id}/messages/friendly-match/${proposed.body.id}/accept`,
        )
        .set('Authorization', `Bearer ${b.token}`)
        .send({ partnerUserId: b.userId })
        .expect(400);

      const accepted = await request(server())
        .post(
          `/conversations/${dm.body.id}/messages/friendly-match/${proposed.body.id}/accept`,
        )
        .set('Authorization', `Bearer ${b.token}`)
        .send({ partnerUserId: bPartner.userId })
        .expect(201);
      expect(accepted.body.friendlyMatch.status).toBe('accepted');
      expect(accepted.body.friendlyMatch.responderPartnerUserId).toBe(
        bPartner.userId,
      );
    });
  });

  describe('Threaded comment replies — §14.6', () => {
    it('a reply-to-a-reply is redirected to the original top-level comment', async () => {
      const author = await signUpPlayer('ThreadAuthor1');
      const replier1 = await signUpPlayer('ThreadReplier1');
      const replier2 = await signUpPlayer('ThreadReplier2');

      // Any real Activity works as a comment target — reuse the friendly
      // match Activity from the describe block above if it landed first;
      // otherwise create a fresh throwaway partner-request-adjacent one is
      // unnecessary — a worldNews-shaped Activity isn't creatable via a
      // public endpoint, so instead create our own via a fresh friendly
      // match confirm, keeping this block independently runnable.
      const dm = await request(server())
        .post('/conversations/dm')
        .set('Authorization', `Bearer ${author.token}`)
        .send({ targetUserId: replier1.userId })
        .expect(201);
      const proposed = await request(server())
        .post(`/conversations/${dm.body.id}/messages/friendly-match`)
        .set('Authorization', `Bearer ${author.token}`)
        .send({ format: 'singles', acceptanceDeadlineHours: 24 })
        .expect(201);
      await request(server())
        .post(
          `/conversations/${dm.body.id}/messages/friendly-match/${proposed.body.id}/accept`,
        )
        .set('Authorization', `Bearer ${replier1.token}`)
        .expect(201);
      const scoreMsg = await request(server())
        .post(`/conversations/${dm.body.id}/messages/score`)
        .set('Authorization', `Bearer ${author.token}`)
        .send({ sets: [{ you: 6, opp: 1 }] })
        .expect(201);
      await request(server())
        .post(
          `/conversations/${dm.body.id}/messages/score/${scoreMsg.body.id}/confirm`,
        )
        .set('Authorization', `Bearer ${replier1.token}`)
        .expect(201);
      const feed = await request(server())
        .get('/activities')
        .set('Authorization', `Bearer ${author.token}`)
        .expect(200);
      const activityId = feed.body.items.find(
        (i: { type: string }) => i.type === 'matchResult',
      ).id;

      const topLevel = await request(server())
        .post(`/activities/${activityId}/comments`)
        .set('Authorization', `Bearer ${author.token}`)
        .send({ content: 'Nice match!' })
        .expect(201);
      expect(topLevel.body.parentCommentId).toBeNull();

      const reply = await request(server())
        .post(`/activities/${activityId}/comments`)
        .set('Authorization', `Bearer ${replier1.token}`)
        .send({ content: 'Thanks!', parentCommentId: topLevel.body.id })
        .expect(201);
      expect(reply.body.parentCommentId).toBe(topLevel.body.id);

      // A reply to the REPLY is redirected to the original top-level
      // comment, never nested under the reply itself.
      const replyToReply = await request(server())
        .post(`/activities/${activityId}/comments`)
        .set('Authorization', `Bearer ${replier2.token}`)
        .send({ content: 'Agreed!', parentCommentId: reply.body.id })
        .expect(201);
      expect(replyToReply.body.parentCommentId).toBe(topLevel.body.id);
    });
  });

  describe('Trust & Reviews — §11', () => {
    it('lets the two real participants of the confirmed Friendly Match above review each other, blocks a stranger, and enforces one review per pair per match', async () => {
      const g = globalThis as Record<string, unknown>;
      const activityId = g.__friendlyMatchActivityId as string;
      const winnerToken = g.__friendlyMatchWinnerToken as string;
      const winnerId = g.__friendlyMatchWinnerId as string;
      const loserToken = g.__friendlyMatchLoserToken as string;
      const loserId = g.__friendlyMatchLoserId as string;
      expect(activityId).toBeDefined();

      const stranger = await signUpPlayer('ReviewsStranger1');

      // The stranger never played this match.
      await request(server())
        .post('/reviews')
        .set('Authorization', `Bearer ${stranger.token}`)
        .send({
          reviewedUserId: winnerId,
          matchRef: activityId,
          matchRefType: 'activity',
          sportsmanship: 5,
          communication: 5,
          punctuality: 5,
          overall: 5,
          wouldPlayAgain: true,
        })
        .expect(403);

      const review = await request(server())
        .post('/reviews')
        .set('Authorization', `Bearer ${loserToken}`)
        .send({
          reviewedUserId: winnerId,
          matchRef: activityId,
          matchRefType: 'activity',
          sportsmanship: 5,
          communication: 4,
          punctuality: 5,
          overall: 5,
          wouldPlayAgain: true,
        })
        .expect(201);
      expect(review.body.reviewedUserId).toBe(winnerId);

      // One review per (reviewer, reviewed, match).
      await request(server())
        .post('/reviews')
        .set('Authorization', `Bearer ${loserToken}`)
        .send({
          reviewedUserId: winnerId,
          matchRef: activityId,
          matchRefType: 'activity',
          sportsmanship: 3,
          communication: 3,
          punctuality: 3,
          overall: 3,
          wouldPlayAgain: false,
        })
        .expect(409);

      // The other direction is a separate, real review.
      await request(server())
        .post('/reviews')
        .set('Authorization', `Bearer ${winnerToken}`)
        .send({
          reviewedUserId: loserId,
          matchRef: activityId,
          matchRefType: 'activity',
          sportsmanship: 4,
          communication: 4,
          punctuality: 4,
          overall: 4,
          wouldPlayAgain: true,
        })
        .expect(201);

      const aggregate = await request(server())
        .get(`/users/${winnerId}/reviews/aggregate`)
        .expect(200);
      expect(aggregate.body.reviewCount).toBe(1);
      expect(aggregate.body.averageOverall).toBe(5);
      expect(aggregate.body.wouldPlayAgainPercent).toBe(100);
    });
  });
});
