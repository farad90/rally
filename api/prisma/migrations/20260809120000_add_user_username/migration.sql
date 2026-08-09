-- Rally UX/Product PRD §9 — separate, globally-unique username, distinct
-- from the existing non-unique "name" (display name). Added nullable first
-- so every existing row can be backfilled with a real, unique value before
-- the NOT NULL + UNIQUE constraints go on — self-contained so this
-- migration is safe to run in any environment (dev/CI) with no separate
-- manual backfill step to remember.

ALTER TABLE "users" ADD COLUMN "username" TEXT;

-- Backfill: derive a normalized slug from each user's display name
-- (lowercase, anything outside [a-z0-9] collapsed to a single '_', leading/
-- trailing '_' trimmed), truncated to 24 chars to leave room for a numeric
-- de-dupe suffix under the 30-char cap. A name that produces an empty or
-- sub-3-char slug (e.g. all-symbols, or very short) falls back to
-- "user_" + an 8-char id fragment. Collisions across different users who'd
-- otherwise land on the identical base slug are de-duped deterministically
-- by row_number() (ordered by createdAt, id) — the first appends nothing,
-- later ones get "_2", "_3", etc.
WITH base AS (
  SELECT
    "id",
    "createdAt",
    NULLIF(
      regexp_replace(
        regexp_replace(lower(trim("name")), '[^a-z0-9]+', '_', 'g'),
        '(^_+|_+$)', '', 'g'
      ),
      ''
    ) AS slug
  FROM "users"
),
padded AS (
  SELECT
    "id",
    "createdAt",
    CASE
      WHEN slug IS NULL OR length(slug) < 3
        THEN 'user_' || substr(replace("id", '-', ''), 1, 8)
      ELSE left(slug, 24)
    END AS base_slug
  FROM base
),
numbered AS (
  SELECT
    "id",
    base_slug,
    row_number() OVER (PARTITION BY base_slug ORDER BY "createdAt", "id") AS rn
  FROM padded
)
UPDATE "users" u
SET "username" = CASE WHEN n.rn = 1 THEN n.base_slug ELSE left(n.base_slug, 24) || '_' || n.rn::text END
FROM numbered n
WHERE u."id" = n."id";

ALTER TABLE "users" ALTER COLUMN "username" SET NOT NULL;

CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
