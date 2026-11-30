import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  TelegramVerifier,
  StubTelegramVerifier,
} from '../src/communities/telegram-verifier';

/**
 * Phase 4 e2e coverage, updated Phase 5 (Follow-Only Social Graph):
 * Community + Membership join policies and the Telegram bridge endpoint's
 * shape/auth, Relationship (coaching only — Connection was removed as a
 * feature, see CLAUDE.md's Phase 5 section), Follow (public vs. private
 * target), and the single-tier profile visibility rule (v2.3 §1.3,
 * superseded).
 *
 * Overrides the real TelegramVerifier (Stage 8 deliverable 3 — a genuine
 * `getChatMember` Bot API call) with the deterministic stub here: this
 * suite tests the verify-member endpoint's plumbing/auth against fake
 * group/user ids, not live Telegram connectivity — that's covered by the
 * real verifier's own unit tests (real-telegram-verifier.spec.ts) and the
 * manual live test against a real bot/group (BOT-PROGRESS.md).
 */
describe('Social graph (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const createdUserNames: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(TelegramVerifier)
      .useClass(StubTelegramVerifier)
      .compile();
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
    await prisma.relationship.deleteMany({
      where: { OR: [{ partyAId: { in: ids } }, { partyBId: { in: ids } }] },
    });
    await prisma.follow.deleteMany({ where: { followerId: { in: ids } } });
    await prisma.membership.deleteMany({ where: { userId: { in: ids } } });
    await prisma.community.deleteMany({ where: { memberships: { none: {} } } });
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

  describe('Other users in list responses', () => {
    it('followers, following and members carry public identity fields only', async () => {
      const owner = await signUpPlayer('LeakOwner');
      const fan = await signUpPlayer('LeakFan');
      for (const who of [owner, fan]) {
        await request(server())
          .patch('/me')
          .set('Authorization', `Bearer ${who.token}`)
          .send({ telegramUsername: 'leak_check' })
          .expect(200);
      }
      const community = await request(server())
        .post('/communities')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Leak Club', sports: ['tennis'], joinPolicy: 'open' })
        .expect(201);
      const communityId = community.body.id as string;
      await request(server())
        .post(`/communities/${communityId}/join`)
        .set('Authorization', `Bearer ${fan.token}`)
        .expect(201);
      for (const [followeeType, followeeId] of [
        ['user', owner.userId],
        ['community', communityId],
      ]) {
        await request(server())
          .post('/follows')
          .set('Authorization', `Bearer ${fan.token}`)
          .send({ followeeType, followeeId })
          .expect(201);
      }

      const publicKeys = [
        'avatarUrl',
        'id',
        'initials',
        'name',
        'tone',
        'username',
      ];
      const keys = (value: object) => Object.keys(value).sort();

      // Anonymous on purpose: these three need no session.
      for (const query of [
        `followeeType=user&followeeId=${owner.userId}`,
        `followeeType=community&followeeId=${communityId}`,
      ]) {
        const followers = await request(server())
          .get(`/follows/followers?${query}`)
          .expect(200);
        expect(followers.body).toHaveLength(1);
        expect(keys(followers.body[0].follower)).toEqual(publicKeys);
      }

      const members = await request(server())
        .get(`/communities/${communityId}/members`)
        .expect(200);
      expect(members.body).toHaveLength(2);
      for (const member of members.body as Array<{ user: object }>) {
        expect(keys(member.user)).toEqual(publicKeys);
      }

      const following = await request(server())
        .get('/follows/following')
        .set('Authorization', `Bearer ${fan.token}`)
        .expect(200);
      const rows = following.body as Array<{
        followeeType: string;
        followeeUserId: string | null;
        followeeUser: object | null;
        followeeCommunity: object | null;
      }>;
      const userRow = rows.find((r) => r.followeeType === 'user')!;
      expect(userRow.followeeUserId).toBe(owner.userId);
      expect(keys(userRow.followeeUser!)).toEqual(publicKeys);
      const communityRow = rows.find((r) => r.followeeType === 'community')!;
      expect(keys(communityRow.followeeCommunity!)).toEqual(['id', 'name']);
    });
  });

  describe('Communities & Membership', () => {
    it('open join policy: joining is instant active', async () => {
      const manager = await signUpPlayer('CommMgr1');
      const joiner = await signUpPlayer('CommJoin1');

      const community = await request(server())
        .post('/communities')
        .set('Authorization', `Bearer ${manager.token}`)
        .send({ name: 'Open Club', sports: ['tennis'], joinPolicy: 'open' })
        .expect(201);

      const membership = await request(server())
        .post(`/communities/${community.body.id}/join`)
        .set('Authorization', `Bearer ${joiner.token}`)
        .expect(201);
      expect(membership.body.status).toBe('active');
    });

    it('request-approval policy: joining is pending until a manager approves', async () => {
      const manager = await signUpPlayer('CommMgr2');
      const joiner = await signUpPlayer('CommJoin2');

      const community = await request(server())
        .post('/communities')
        .set('Authorization', `Bearer ${manager.token}`)
        .send({
          name: 'Approval Club',
          sports: ['padel'],
          joinPolicy: 'request_approval',
        })
        .expect(201);

      const requested = await request(server())
        .post(`/communities/${community.body.id}/join`)
        .set('Authorization', `Bearer ${joiner.token}`)
        .expect(201);
      expect(requested.body.status).toBe('requested');

      // A non-manager cannot approve.
      await request(server())
        .post(
          `/communities/${community.body.id}/memberships/${requested.body.id}/approve`,
        )
        .set('Authorization', `Bearer ${joiner.token}`)
        .expect(403);

      const approved = await request(server())
        .post(
          `/communities/${community.body.id}/memberships/${requested.body.id}/approve`,
        )
        .set('Authorization', `Bearer ${manager.token}`)
        .expect(201);
      expect(approved.body.status).toBe('active');
    });

    it('invite-only policy: self-service join is rejected; manager can add directly', async () => {
      const manager = await signUpPlayer('CommMgr3');
      const outsider = await signUpPlayer('CommOut3');

      const community = await request(server())
        .post('/communities')
        .set('Authorization', `Bearer ${manager.token}`)
        .send({
          name: 'Invite Club',
          sports: ['pickleball'],
          joinPolicy: 'invite_only',
        })
        .expect(201);

      await request(server())
        .post(`/communities/${community.body.id}/join`)
        .set('Authorization', `Bearer ${outsider.token}`)
        .expect(403);

      const added = await request(server())
        .post(`/communities/${community.body.id}/members`)
        .set('Authorization', `Bearer ${manager.token}`)
        .send({ userId: outsider.userId })
        .expect(201);
      expect(added.body.status).toBe('active');
    });

    it('private community: member lists are readable by its active members only', async () => {
      const founder = await signUpPlayer('CommMgrPriv');
      const member = await signUpPlayer('CommMemPriv');
      const pending = await signUpPlayer('CommPendPriv');
      const outsider = await signUpPlayer('CommOutPriv');

      const community = await request(server())
        .post('/communities')
        .set('Authorization', `Bearer ${founder.token}`)
        .send({
          name: 'Private Club',
          sports: ['tennis'],
          visibility: 'private',
          joinPolicy: 'request_approval',
        })
        .expect(201);
      const base = `/communities/${community.body.id}`;
      await request(server())
        .post(`${base}/members`)
        .set('Authorization', `Bearer ${founder.token}`)
        .send({ userId: member.userId })
        .expect(201);
      await request(server())
        .post(`${base}/join`)
        .set('Authorization', `Bearer ${pending.token}`)
        .expect(201);

      for (const status of ['active', 'requested', 'left', 'removed']) {
        const url = `${base}/members?status=${status}`;
        await request(server()).get(url).expect(403);
        for (const who of [outsider, pending]) {
          await request(server())
            .get(url)
            .set('Authorization', `Bearer ${who.token}`)
            .expect(403);
        }
        for (const who of [founder, member]) {
          await request(server())
            .get(url)
            .set('Authorization', `Bearer ${who.token}`)
            .expect(200);
        }
      }
    });

    it('Telegram bridge: unverified stub does not grant membership, even for invite-only', async () => {
      const manager = await signUpPlayer('CommMgr4');
      const outsider = await signUpPlayer('CommOut4');

      const community = await request(server())
        .post('/communities')
        .set('Authorization', `Bearer ${manager.token}`)
        .send({
          name: 'Bridge Club',
          sports: ['tennis'],
          joinPolicy: 'invite_only',
          telegramGroupId: 'tg_group_1',
        })
        .expect(201);

      const result = await request(server())
        .post(`/communities/${community.body.id}/telegram/verify-member`)
        .set('Authorization', `Bearer ${outsider.token}`)
        .send({ telegramUserId: 'tg_user_1' })
        .expect(201);
      // This suite overrides TelegramVerifier with the stub (always
      // false) — verifies the endpoint's shape/auth and correctly does
      // NOT grant membership, not real Telegram connectivity.
      expect(result.body.verified).toBe(false);

      const members = await request(server())
        .get(`/communities/${community.body.id}/members`)
        .expect(200);
      expect(
        members.body.find(
          (m: { userId: string }) => m.userId === outsider.userId,
        ),
      ).toBeUndefined();
    });
  });

  describe('Relationships — coaching', () => {
    it('requires the requester to be one of the two named parties', async () => {
      const coach = await signUpPlayer('Coach1');
      const student = await signUpPlayer('Student1');
      const bystander = await signUpPlayer('Bystander1');

      await request(server())
        .post('/relationships/coaching')
        .set('Authorization', `Bearer ${bystander.token}`)
        .send({ coachUserId: coach.userId, studentUserId: student.userId })
        .expect(403);
    });

    it('request -> accept -> active, then end -> ended', async () => {
      const coach = await signUpPlayer('Coach2');
      const student = await signUpPlayer('Student2');

      const relationship = await request(server())
        .post('/relationships/coaching')
        .set('Authorization', `Bearer ${coach.token}`)
        .send({ coachUserId: coach.userId, studentUserId: student.userId })
        .expect(201);
      expect(relationship.body.status).toBe('requested');

      // The requester cannot accept their own request.
      await request(server())
        .post(`/relationships/${relationship.body.id}/accept`)
        .set('Authorization', `Bearer ${coach.token}`)
        .expect(403);

      const accepted = await request(server())
        .post(`/relationships/${relationship.body.id}/accept`)
        .set('Authorization', `Bearer ${student.token}`)
        .expect(201);
      expect(accepted.body.status).toBe('active');

      const ended = await request(server())
        .post(`/relationships/${relationship.body.id}/end`)
        .set('Authorization', `Bearer ${coach.token}`)
        .expect(201);
      expect(ended.body.status).toBe('ended'); // coaching's "previous" label, not connection's "removed"
    });
  });

  describe('Follows', () => {
    it('following a public profile is instant active', async () => {
      const follower = await signUpPlayer('FollowerPub');
      const target = await signUpPlayer('TargetPub'); // public by default

      const follow = await request(server())
        .post('/follows')
        .set('Authorization', `Bearer ${follower.token}`)
        .send({ followeeType: 'user', followeeId: target.userId })
        .expect(201);
      expect(follow.body.status).toBe('active');
    });

    it('following a private profile is pending until the owner accepts', async () => {
      const follower = await signUpPlayer('FollowerPriv');
      const target = await signUpPlayer('TargetPriv');
      await request(server())
        .patch('/me')
        .set('Authorization', `Bearer ${target.token}`)
        .send({ profileVisibility: 'private' })
        .expect(200);

      const follow = await request(server())
        .post('/follows')
        .set('Authorization', `Bearer ${follower.token}`)
        .send({ followeeType: 'user', followeeId: target.userId })
        .expect(201);
      expect(follow.body.status).toBe('pending');

      const accepted = await request(server())
        .post(`/follows/${follow.body.id}/accept`)
        .set('Authorization', `Bearer ${target.token}`)
        .expect(201);
      expect(accepted.body.status).toBe('active');
    });

    it('rejects a duplicate follow', async () => {
      const follower = await signUpPlayer('FollowerDup');
      const target = await signUpPlayer('TargetDup');
      await request(server())
        .post('/follows')
        .set('Authorization', `Bearer ${follower.token}`)
        .send({ followeeType: 'user', followeeId: target.userId })
        .expect(201);
      await request(server())
        .post('/follows')
        .set('Authorization', `Bearer ${follower.token}`)
        .send({ followeeType: 'user', followeeId: target.userId })
        .expect(409);
    });
  });

  describe('Single-tier profile visibility (v2.3 §1.3, superseded Phase 5)', () => {
    it('a public profile shows full data to an anonymous viewer', async () => {
      const target = await signUpPlayer('VisPublic');
      const res = await request(server())
        .get(`/users/${target.userId}/profile`)
        .expect(200);
      expect(res.body.tier).toBe('public');
      expect(res.body).toHaveProperty('bio');
    });

    it('a private profile shows only basics to a viewer with no relation', async () => {
      const target = await signUpPlayer('VisPrivNone');
      const viewer = await signUpPlayer('VisViewerNone');
      await request(server())
        .patch('/me')
        .set('Authorization', `Bearer ${target.token}`)
        .send({ profileVisibility: 'private' })
        .expect(200);

      const res = await request(server())
        .get(`/users/${target.userId}/profile`)
        .set('Authorization', `Bearer ${viewer.token}`)
        .expect(200);
      expect(res.body.tier).toBe('none');
      expect(res.body).not.toHaveProperty('bio');
      expect(res.body).not.toHaveProperty('recentActivity');
    });

    it('an approved Follow unlocks the FULL tier — bio, achievements, and recent activity, same as Connection used to', async () => {
      const target = await signUpPlayer('VisPrivFollow');
      const viewer = await signUpPlayer('VisViewerFollow');
      await request(server())
        .patch('/me')
        .set('Authorization', `Bearer ${target.token}`)
        .send({ profileVisibility: 'private' })
        .expect(200);

      const follow = await request(server())
        .post('/follows')
        .set('Authorization', `Bearer ${viewer.token}`)
        .send({ followeeType: 'user', followeeId: target.userId })
        .expect(201);
      await request(server())
        .post(`/follows/${follow.body.id}/accept`)
        .set('Authorization', `Bearer ${target.token}`)
        .expect(201);

      const res = await request(server())
        .get(`/users/${target.userId}/profile`)
        .set('Authorization', `Bearer ${viewer.token}`)
        .expect(200);
      expect(res.body.tier).toBe('follow');
      expect(res.body).toHaveProperty('recentActivity');
      expect(res.body).toHaveProperty('bio');
      expect(res.body).toHaveProperty('achievements');
    });

    it('POST /relationships/connections no longer exists (Connection removed as a feature)', async () => {
      const a = await signUpPlayer('ConnGone1');
      const b = await signUpPlayer('ConnGone2');
      await request(server())
        .post('/relationships/connections')
        .set('Authorization', `Bearer ${a.token}`)
        .send({ targetUserId: b.userId })
        .expect(404);
    });
  });
});
