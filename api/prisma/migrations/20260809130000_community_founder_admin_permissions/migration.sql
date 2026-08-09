-- Rally UX/Product PRD §6 — Community Founder/Admin permission model,
-- replacing the flat member|manager MembershipRole. See CLAUDE.md's
-- "Phase 2 — Community Founder/Admin permissions" section for the full
-- design writeup.
--
-- Order:
--   1. Add a temporary role_target TEXT column (can't write 'admin'/
--      'founder' into the old-typed role column yet — the old enum only
--      has 'member'/'manager').
--   2. Backfill role_target: per community, the earliest active 'manager'
--      membership (by requestedAt, then id) becomes 'founder'; every
--      other active 'manager' row in that community becomes 'admin';
--      every 'member' row (and any inactive/left/removed 'manager' row,
--      which has no bearing on who's founder) stays/falls back to
--      'member'. A community with zero active 'manager' rows simply gets
--      no founder from this migration — a real but rare data-integrity
--      edge case, not invented around.
--   3. Recreate MembershipRole as member|admin|founder (Postgres can't
--      rename/drop-and-add enum values in one step for a type already in
--      use — same "recreate the type" technique this repo's own
--      20260730120000_follow_only_social_graph migration already used
--      for shrinking ChallengePolicy), casting the column via
--      role_target (not the old `role` column, which can't hold the new
--      text values until the type is swapped).
--   4. Drop the temporary role_target column.
--   5. Add the new CommunityPermission enum + Membership.adminPermissions
--      array column.
--   6. Backfill adminPermissions to all 7 permissions for every row that
--      became 'admin' above — a ONE-TIME non-regression step (existing
--      managers already had full manager capability before this
--      migration; this preserves it). Never confused with a going-
--      forward policy — new admins created after this migration get only
--      what their Founder explicitly grants (PRD §6: "Do not
--      automatically give every Admin all Founder permissions").

-- 1. Temporary staging column.
ALTER TABLE "memberships" ADD COLUMN "role_target" TEXT;

-- 2. Backfill.
UPDATE "memberships" SET "role_target" = 'member' WHERE "role" = 'member';

WITH manager_rows AS (
  SELECT "id",
         row_number() OVER (PARTITION BY "communityId" ORDER BY "requestedAt", "id") AS community_rank
  FROM "memberships"
  WHERE "role" = 'manager' AND "status" = 'active'
)
UPDATE "memberships" m
SET "role_target" = 'founder'
FROM manager_rows r
WHERE m."id" = r."id" AND r.community_rank = 1;

UPDATE "memberships"
SET "role_target" = 'admin'
WHERE "role" = 'manager' AND "role_target" IS NULL;

-- Any remaining unset row (an inactive 'manager' membership with no
-- bearing on who's founder) falls back to 'member' — never leaves the
-- NOT NULL `role` column without a valid value once the type swap below
-- runs.
UPDATE "memberships" SET "role_target" = 'member' WHERE "role_target" IS NULL;

-- 3. Recreate MembershipRole.
BEGIN;
CREATE TYPE "MembershipRole_new" AS ENUM ('member', 'admin', 'founder');
ALTER TABLE "memberships" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "memberships" ALTER COLUMN "role" TYPE "MembershipRole_new" USING ("role_target"::"MembershipRole_new");
ALTER TYPE "MembershipRole" RENAME TO "MembershipRole_old";
ALTER TYPE "MembershipRole_new" RENAME TO "MembershipRole";
DROP TYPE "MembershipRole_old";
ALTER TABLE "memberships" ALTER COLUMN "role" SET DEFAULT 'member';
COMMIT;

-- 4. Drop the staging column.
ALTER TABLE "memberships" DROP COLUMN "role_target";

-- 5. New CommunityPermission enum + adminPermissions column.
CREATE TYPE "CommunityPermission" AS ENUM (
  'manage_members', 'manage_competitions', 'manage_events', 'manage_polls',
  'manage_announcements', 'manage_news', 'moderate_content'
);
ALTER TABLE "memberships" ADD COLUMN "adminPermissions" "CommunityPermission"[] NOT NULL DEFAULT '{}';

-- 6. Non-regression backfill: every existing Admin (a former Manager)
-- keeps full capability post-migration — see the header comment above
-- for why this is a one-time step, not a going-forward policy.
UPDATE "memberships"
SET "adminPermissions" = ARRAY[
  'manage_members', 'manage_competitions', 'manage_events', 'manage_polls',
  'manage_announcements', 'manage_news', 'moderate_content'
]::"CommunityPermission"[]
WHERE "role" = 'admin';
