# BACKEND-PROGRESS.md — Stage 7 (NestJS backend)

Tracks phase-by-phase progress through the Stage 7 build so this can resume
cleanly across sessions. Update after every phase. See CLAUDE.md for the
full spec and the six-phase plan; see `docs/` for the architecture docs this
schema/logic is built against.

## Structure decision

Top-level `api/` directory alongside the Expo app (not a monorepo) — simpler
for a two-app repo where the mobile app and API deploy independently
(Iran-market Postgres hosting per CLAUDE.md's env checklist). Noted here per
the prompt's "your call, note it in BACKEND-PROGRESS.md."

## Stack notes (things future sessions need to know)

- **Prisma 7** (latest at build time) changed the connection model
  significantly from earlier Prisma versions written about in most
  tutorials/training data:
  - `datasource.url` is **no longer valid inside `schema.prisma`**. Prisma
    Migrate/introspection read the connection string from `prisma.config.ts`
    (`datasource: { url: process.env.DATABASE_URL }`, loaded via `dotenv`).
  - `PrismaClient` at runtime **requires a driver adapter** — no more
    implicit engine-binary connection from a schema `url`. We use
    `@prisma/adapter-pg` (`pg` under the hood). See
    [api/src/prisma/prisma.service.ts](api/src/prisma/prisma.service.ts).
  - Seeding is configured via `prisma.config.ts`'s `migrations.seed`
    (package.json's old `"prisma": {"seed": ...}` key is not used), running
    [api/prisma/seed.ts](api/prisma/seed.ts) through `ts-node`.
  - `npx prisma init` also scaffolds `.claude/skills/`, `.windsurf/skills/`,
    `.agents/skills/`, `skills-lock.json` (Prisma's own AI-assistant
    reference docs) — removed, irrelevant to this repo.
- **npm's `allow-scripts` gate**: fresh `npm install` in this environment
  blocks native/postinstall scripts (bcrypt, prisma engines, etc.) until
  approved via `npm approve-scripts <pkg>`. Already approved for the
  packages currently in `package.json`; re-run if a future `npm install`
  adds another package with an install script and things silently don't
  work (e.g. bcrypt failing to load its native binding).
- **`tsconfig.json`/`tsconfig.build.json`**: the Nest 11 default template
  has no `rootDir`, so without a fix `tsc` includes `prisma.config.ts` (repo
  root) in the same compilation as `src/`, producing `dist/src/main.js`
  instead of `dist/main.js` (breaks `npm run start:prod`'s `node dist/main`).
  Fixed by setting `rootDir: "./src"` in `tsconfig.json` and excluding
  `prisma/` + `prisma.config.ts` from `tsconfig.build.json`.
- **Docker networking in this sandbox is slow to establish but does work**
  — first `docker pull` attempts timed out (>90s) before the registry
  connection warmed up; retries succeeded. If a fresh environment's first
  `docker compose up` seems to hang, that's expected — retry rather than
  assuming Docker Hub is unreachable.
- Local dev stack: [docker-compose.yml](docker-compose.yml) at repo root —
  Postgres 16 (`rally`/`rally`/`rally` on 5432) + Redis 7 (6379). Not yet
  used by any code (BullMQ wiring starts Phase 3).

## Phase 1 — Project setup + full schema — DONE

- Scaffolded NestJS 11 in `api/` (`npx @nestjs/cli new`).
- Installed: `@prisma/client` + `@prisma/adapter-pg` + `pg` (ORM),
  `@nestjs/config` (env), `@nestjs/jwt` + `@nestjs/passport` + `passport` +
  `passport-jwt` (auth, Phase 2), `@nestjs/bullmq` + `bullmq` + `ioredis`
  (queues, Phase 3+), `class-validator` + `class-transformer` (DTOs),
  `bcrypt` (password hashing, Phase 2), `uuid`.
- Full schema in [api/prisma/schema.prisma](api/prisma/schema.prisma) —
  every entity from the CLAUDE.md Stage 7 prompt: identity/auth (User,
  AuthMethod, Session), roles/profiles (Role, PlayerProfile, CoachProfile),
  SportConfig, social graph (Relationship, Follow), Community/Membership,
  the full Competition Engine (Competition, Stage, Entry, Fixture, Result,
  ProgressionRule, StandingEntry), Activity Engine (Activity,
  NotificationEvent), chat (Conversation, ConversationMember, Message).
  Format-specific rules (LadderRules, tournament/league/box/team rules)
  live as JSON on `Competition.formatRulesConfig` — validated in
  application code against v2.3/v2.4's field tables, not modeled as rigid
  columns, per the standing "new format = JSON shape, not a migration"
  instruction.
- Initial migration applied (`20260721124233_init`) against local Postgres
  via `docker-compose.yml`.
- `SportConfig` seeded (tennis/padel/pickleball) —
  [api/prisma/seed.ts](api/prisma/seed.ts) — including the tennis/padel/
  pickleball scoring presets from v2.3 §2.0 in `scoringSchemas`.
- App boots, connects to Postgres via the driver adapter, serves `GET /`.
  `npm run build` and `npm test` both clean.

### Deviations from the literal Stage 7 spec (documented per CLAUDE.md's
instruction to flag divergence rather than silently changing shape)

- `Session.refreshToken` → `Session.refreshTokenHash`. Storing a raw
  refresh token in the database is a real credential-leak risk if the DB is
  ever exposed; the field holds a hash (bcrypt) instead. Phase 2 hashes on
  issuance, compares on refresh. This is an internal schema field, not a
  documented frontend/API contract, so the rename doesn't affect
  AUTH-DONE.md's endpoint contracts.
- `Entry` gained `name` and `rating` (both optional) beyond the spec's
  literal `{ id, stageId, type, memberUserIds[], seed }` — mirrors
  `src/types/engine.ts`'s frontend `Entry` shape so API responses can
  satisfy the frontend contract (display name, rating) without an extra
  client-side join.
- `Fixture` gained `court` (optional) and `round` (optional) — same reason,
  mirrors `src/types/engine.ts`'s `Fixture.court` and supports round-based
  bracket/pool rendering (Phase 3).
- `Result` gained `winnerEntryId` (optional) alongside `scoreJson` — the
  frontend's embedded `Fixture.result` shape (`{winnerEntryId, sets}`) is
  reconstructed from these two fields at the API boundary; storing
  `winnerEntryId` directly (not just buried in JSON) is needed for
  `StandingPolicy` computation in Phase 3.

## Phase 2 — Auth module — NOT STARTED

Next up. Endpoints: signup/login (email, mobile-OTP, Telegram initData
stub), account linking, session issuance matching AUTH-DONE.md, avatar
pull-once-from-Telegram logic (stubbed — real Bot API call is Stage 8).

## Phase 3 — Competition Engine core — NOT STARTED

Ladder (full rules) + Single Elim (+Double Elim/Consolation/Feed-in) +
Round Robin (+Group+Knockout). Will need to extend the schema with
`Challenge` and `LadderLeave` tables (not in the Phase 1 spec's literal
entity list — inferred as necessary for the challenge lifecycle's
reach/rematch/cooldown business logic) via a new migration at the start of
this phase.

## Phase 4 — Community, Membership, Social graph — NOT STARTED

## Phase 5 — Activity Engine + Notifications — NOT STARTED

## Phase 6 — Chat backing structured messages — NOT STARTED
