-- Phase 5 (Settings & Feature Additions: Follow-Only Social Graph).
-- Collapses the old two-tier (Connection > Follow) private-profile
-- visibility model into a single tier: an active/approved Follow now
-- unlocks everything an active Connection used to. Connection is removed
-- as a creatable feature (RelationshipType.connection is kept on the enum
-- only so historical rows stay valid data — see schema.prisma's comment).
--
-- This migration does three things, in an order that matters:
--   1. Add the new `migratedFromRelationshipId` column to `follows` (must
--      exist before step 2 can write to it).
--   2. Data backfill: every currently-`active` `type: 'connection'`
--      Relationship represents two people who had mutually connected —
--      mirror it into two active Follow rows (A follows B, B follows A)
--      so neither side silently loses visibility into the other once
--      Connection disappears as a concept. `ON CONFLICT ... DO UPDATE`
--      against the existing partial unique index
--      (follows_follower_followee_user_unique), forcing status to
--      'active' even if one side already had a non-active (e.g.
--      'pending') organic Follow row toward the other — an active
--      Connection previously granted BOTH sides full mutual visibility
--      regardless of Follow state, so a stale 'pending' row must not be
--      left blocking that same visibility post-migration. An already-
--      'active' organic Follow is harmlessly re-set to 'active' (no-op)
--      and gains a `migratedFromRelationshipId` tag, which is still an
--      accurate statement (this pair DID have a connection). Rows with
--      status 'requested'/'ended'/'declined'/'removed' represent no
--      confirmed mutual visibility and are intentionally left as
--      untouched historical Relationship rows, not migrated into Follow.
--   3. Data backfill: any `User.challengePolicy` currently set to the
--      soon-to-be-removed `'connections'` value is moved to `'anyone'`
--      (its entire premise — gating by Connection — no longer exists;
--      this value was already confirmed unenforced anywhere in the
--      codebase before removal, but the backfill still runs for
--      correctness in any environment where it might have been set).
--   4. AlterEnum: drop `'connections'` from `ChallengePolicy` (must run
--      after step 3, or the ALTER fails on any row still using it).

-- 1. New column on follows, nullable, defaults NULL for every existing
--    and future organically-created row.
ALTER TABLE "follows" ADD COLUMN "migratedFromRelationshipId" TEXT;

-- 2. Backfill: mirror every active connection Relationship into two
--    active Follow rows.
INSERT INTO "follows" (
  "id", "followerId", "followeeType", "followeeUserId", "status",
  "createdAt", "migratedFromRelationshipId"
)
SELECT gen_random_uuid()::text, r."partyAId", 'user', r."partyBId", 'active',
       now(), r."id"
FROM "relationships" r
WHERE r."type" = 'connection' AND r."status" = 'active'
ON CONFLICT ("followerId", "followeeUserId") WHERE "followeeType" = 'user'
DO UPDATE SET "status" = 'active', "migratedFromRelationshipId" = EXCLUDED."migratedFromRelationshipId";

INSERT INTO "follows" (
  "id", "followerId", "followeeType", "followeeUserId", "status",
  "createdAt", "migratedFromRelationshipId"
)
SELECT gen_random_uuid()::text, r."partyBId", 'user', r."partyAId", 'active',
       now(), r."id"
FROM "relationships" r
WHERE r."type" = 'connection' AND r."status" = 'active'
ON CONFLICT ("followerId", "followeeUserId") WHERE "followeeType" = 'user'
DO UPDATE SET "status" = 'active', "migratedFromRelationshipId" = EXCLUDED."migratedFromRelationshipId";

-- 3. Backfill any existing 'connections' challengePolicy to 'anyone'
--    before the enum value is dropped below.
UPDATE "users" SET "challengePolicy" = 'anyone' WHERE "challengePolicy" = 'connections';

-- 4. AlterEnum — drop 'connections' from ChallengePolicy (Postgres has no
--    direct DROP VALUE, so this recreates the type, same pattern Prisma
--    Migrate itself generates for enum-value removal).
BEGIN;
CREATE TYPE "ChallengePolicy_new" AS ENUM ('anyone');
ALTER TABLE "public"."users" ALTER COLUMN "challengePolicy" DROP DEFAULT;
ALTER TABLE "users" ALTER COLUMN "challengePolicy" TYPE "ChallengePolicy_new" USING ("challengePolicy"::text::"ChallengePolicy_new");
ALTER TYPE "ChallengePolicy" RENAME TO "ChallengePolicy_old";
ALTER TYPE "ChallengePolicy_new" RENAME TO "ChallengePolicy";
DROP TYPE "public"."ChallengePolicy_old";
ALTER TABLE "users" ALTER COLUMN "challengePolicy" SET DEFAULT 'anyone';
COMMIT;
