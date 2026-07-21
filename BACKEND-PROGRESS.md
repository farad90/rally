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
  ever exposed; the field holds a SHA-256 hash instead (Phase 2: refresh
  tokens are opaque 384-bit random values, so a fast deterministic hash is
  adequate for exact-match lookup — unlike passwords/OTP codes, which use
  bcrypt because their input space is small enough to brute-force offline).
  This is an internal schema field, not a documented frontend/API contract,
  so the rename doesn't affect AUTH-DONE.md's endpoint contracts.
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

## Phase 2 — Auth module — DONE

- New migration `20260721145525_auth_otp_and_derived_fields`: added
  `User.initials`/`User.tone` (derived at write time, ported verbatim from
  `src/store/auth.ts`'s `initialsFor`/`toneFor` — see
  [api/src/common/user-derived.ts](api/src/common/user-derived.ts) — so
  `SessionUser` responses match the frontend field-for-field without every
  reader recomputing them), `AuthMethod.passwordHash` (email-only), and a
  new `OtpCode` model (not in the Phase 1 spec's literal entity list —
  needed because the frontend's shared identifier→otp flow, `app/
  identifier.tsx` → `app/otp.tsx`, requires a real server-verified code for
  signup/login/link/reset-password).
- **Auth module**
  ([api/src/auth/](api/src/auth/)): `POST /auth/otp/request`, `POST
  /auth/signup`, `POST /auth/login`, `POST /auth/refresh`, `POST
  /auth/logout`, `POST /auth/reset-password`, `POST /auth/link` (JWT-guarded),
  `DELETE /auth/methods/:type` (JWT-guarded) — email/mobile/Telegram, fully
  symmetric per Telegram doc §4.
  - `TelegramAuthService` implements the **real** Telegram Web App
    `initData` HMAC-SHA256 verification algorithm (Telegram doc §3.1/§4) —
    genuinely testable now with no live bot, since the signing algorithm is
    public. Unit-tested in
    [telegram-auth.service.spec.ts](api/src/auth/telegram-auth.service.spec.ts)
    (valid payload, tampered hash, wrong bot token, stale `auth_date`,
    missing hash, name-fallback chain).
  - `OtpService` generates/hashes (bcrypt)/verifies 6-digit codes,
    10-minute expiry. "Sending" the code is a stub — logs it via `Logger`
    (no SMS/email delivery infra exists yet; same TODO-stub pattern as
    push/Telegram elsewhere in this plan).
  - `SessionService` issues JWT access tokens (15m) + opaque random refresh
    tokens (30d, SHA-256-hashed at rest, rotated on every `/auth/refresh`,
    revocable). Matches CLAUDE.md's locked "JWT access + refresh" stack
    decision.
  - Telegram doc §4.1 avatar pull-once: `TelegramAuthService
    .resolveAvatarUrl()` passes through `initData`'s `user.photo_url` when
    present (best-effort placeholder for Stage 7); a real `getUserProfile
    Photos()` Bot API call + download-and-store-as-Rally-asset needs a live
    bot (Stage 8). The "only overwrite when `avatarSource === 'initials'`"
    guard is implemented identically to the frontend mock, both at signup
    and at link time.
- **Users module** ([api/src/users/](api/src/users/)): `GET /me`, `PATCH
  /me` (bundles `updateName`/`updateAvatar`/`setProfileVisibility`/
  `setCoachVisibility`/`setChallengePolicy`/`setNotificationPref`/
  `setCalendarSystemPref`/`setUserLocale` into one partial-update resource
  — not in AUTH-DONE.md's literal table but necessary glue for the
  already-built Settings screens to have something real to call), `PATCH
  /me/onboarding`, `DELETE /me`.
- `SessionUserDto` mapper
  ([api/src/users/session-user.mapper.ts](api/src/users/session-user.mapper.ts))
  produces the exact `SessionUser` JSON shape from `src/store/auth.ts`,
  including converting `AuthMethod.verifiedAt` from a `Date` to the
  frontend's expected epoch-`number`.
- 14 e2e tests ([api/test/auth.e2e-spec.ts](api/test/auth.e2e-spec.ts))
  against the real local Postgres: signup/login/link/unlink/refresh/logout,
  duplicate-identifier rejection, wrong-OTP rejection, unknown-identifier
  login rejection, last-auth-method-can't-unlink guard, Telegram signup
  with a validly-signed payload, Telegram signup rejected on a tampered
  signature. Plus manual end-to-end curl verification of every endpoint
  against the live dev server before writing the automated suite. 6 unit
  tests for `TelegramAuthService`. `npm run build`, `npm test`, `npm run
  test:e2e`, and `npm run lint` all clean.

### Deviations from AUTH-DONE.md (flagged per CLAUDE.md's instruction)

- **`POST /auth/signup`'s body includes `code`** for email/mobile, even
  though AUTH-DONE.md's contract table shows `{ method, email, name,
  password }` / `{ method, mobile, name }` without one. The table's prose
  directly underneath it says code validation happens "in the /auth/login
  **and /auth/signup** calls" — read together, the table's body examples
  look like an abbreviation, not a deliberate omission. Implemented with
  `code` required; flagged here rather than silently picking one reading.
- **`POST /auth/otp/request` is a wholly new endpoint**, not in
  AUTH-DONE.md's table at all. The mock frontend never "sends" anything
  (it's 100% client-side, "any 6 digits verifies"), so there was no mock
  action to map to a real contract for the send-a-code step itself. Without
  it, nothing could ever generate a real code for signup/login/link/reset
  to verify. Stage 7/8 frontend wiring should call this from
  `app/identifier.tsx`'s "Continue" button once a real backend exists —
  currently out of scope (backend-only stage).
- **`POST /auth/login` (and Telegram login) 404s on an unrecognized
  identifier instead of silently creating an account.** AUTH-DONE.md
  explicitly documents the mock's opposite behavior as intentional *for the
  mock's own demo walkthrough* ("an identifier never signed up or linked...
  is correctly treated as a brand-new account"). A real backend must not
  auto-create accounts on login — that's what `/auth/signup` is for, and
  silent account creation on login is a correctness/security anti-pattern
  (e.g. a typo'd email would silently start a new empty account instead of
  surfacing an error). This is a deliberate improvement over the mock's
  convenience behavior, not an oversight.
- **Telegram `link`/`signup` DTOs use `initData`, not `identifier` +
  `code`** — AUTH-DONE.md's table's `{ type, identifier, code }` shape for
  `/auth/link` describes the email/mobile case; Telegram has no OTP concept
  (identity is proven by the signed `initData` payload itself, not a
  mailed/texted code), so it necessarily takes a different body shape. Both
  shapes are handled by the same endpoint, discriminated on `type`/`method`.
- **`Session.refreshTokenHash` is SHA-256, not bcrypt** — see the Phase 1
  deviations section above (opaque high-entropy tokens don't need bcrypt's
  slow hashing; passwords and OTP codes still use bcrypt).

## Phase 3 — Competition Engine core — DONE

Ladder (full rules, built first and thoroughly per the brief), Single
Elimination (seeding, byes, round advancement, champion), and Round Robin
(+ Group+Knockout composition). Swiss/League/Box/Team/Double-Elim-loser-
bracket/Compass/Consolation/Feed-in are the documented fast-follow (below).

- **Schema**: new migration `20260721153609_competition_engine_challenge_leave`
  adds `Challenge` (issue/accept/decline/expire lifecycle) and `LadderLeave`
  (vacation windows) — flagged in the Phase 1 notes as an expected Phase 3
  addition, not in the literal entity list.
- **Pure engine functions** (`api/src/competitions/engine/`, 49 unit tests,
  no DB — deliberately isolated so the trickiest math is independently
  verifiable): `bracket-seeding.ts` (standard reflection-seeding + bye
  placement — **caught and fixed a real bug during testing**: byes were
  originally being handed to the *seed's own* draw slot instead of their
  *opponent's* slot, which would have eliminated top seeds instead of
  advancing them for free), `round-robin.ts` (circle-method scheduling +
  snake-draft group assignment), `ladder-standing-policy.ts` (swap/cascade),
  `ladder-reach.ts` (reach-window walk with leave-skipping), `score-
  validation.ts` (tennis/padel/pickleball score legality + winner
  determination, reads `scoringFormatConfig` — never hardcodes "best of 3").
- **Format rules** (`api/src/competitions/format-rules/`): `LadderRules`
  (v2.3 §2, every field + the Standard Ladder preset), `BracketRules`
  (v2.4 §2.1 base + variant discriminator), `PoolRules` (v2.4 §3.1 base +
  Group+Knockout fields; Swiss typed but not engine-wired yet), shared
  `ScoringFormatConfig` (v2.3 §2.0 / v2.4 §1). `resolveFormatRulesConfig()`
  merges organizer overrides onto the preset — ships filled-in, never a
  wall of blank fields, per the standing instruction.
- **Seeding** (`seeding.service.ts`): one method per Stage type, each doing
  exactly what the doc says and nothing else — ladder gets ranked
  `StandingEntry` rows and no fixtures (fixtures come from challenges);
  bracket generates round-1 pairings + empty shells for later rounds and
  auto-resolves byes, propagating the free winner into round 2 immediately;
  pool generates every pairwise fixture (+ per-group for Group+Knockout,
  snake-seeded).
- **Challenge lifecycle** (`challenges/challenges.service.ts`) — every
  LadderRules field from v2.3 §2.3-§2.4 is a real, enforced filter, not
  decorative: reach (up/down, leave-skip-aware), `maxConcurrentChallenges
  PerPlayer` (both challenger's own cap AND the target's), post-match
  cooldowns (winner/loser, read from the pair's most recent *confirmed*
  fixture), rematch limits + consecutive-rematch blocking (this cycle =
  since the Stage was created — no cycle-rollover scheduler exists yet, see
  below). `GET /stages/:id/challengeable?entryId=` is the same eligibility
  computation the Telegram bot's "free to challenge" list (Stage 8, doc
  §13.3) will call.
- **BullMQ deadlines** (`deadlines/`) — first real use of the Redis/BullMQ
  stack decision. One queue, three job types, all idempotent/self-checking
  (no-op if the state already resolved by the time the job fires):
  `challenge-expiry` (`challengeResponseWindowHours`), `match-deadline`
  (`matchDeadlineDaysAfterAccept` — the ONE combined window per v2.3 §2.4,
  not two separate deadlines), `result-reporting-deadline` (wired as
  infrastructure but **not yet scheduled from anywhere** — its natural
  trigger is a fixture's `scheduledAt` being set, which only happens once
  Phase 6 wires the chat schedule-proposal flow; documented gap, not a bug).
  Both deadline job types apply the same `noShowPolicy`
  (`forfeitToChallenger` auto-creates a Result and applies the standings
  update; `voidChallenge` marks the fixture voided; `organizerReview` is a
  documented no-op until Phase 5's Activity Engine gives the organizer a
  real flagged-item surface).
- **Results** (`results/`): `POST /fixtures/:id/result` (report) → `POST
  .../confirm` (opponent or organizer confirms, triggers the stage-
  appropriate StandingPolicy/ProgressionRule) → `POST .../dispute`
  (organizer can still confirm afterward to resolve it — no separate
  dispute-resolution endpoint built, per "already routes to the organizer,
  no new mechanism needed").
- **Progression** (`progression.service.ts`): bracket round-advancement is
  computed directly from round/match-index order (same math as seed-time
  bye placement). `endOfCycleFormat: topNKnockout` and Group+Knockout's
  advancement are BOTH literally `ProgressionRule: top-N -> new bracket
  Stage` — organizer-triggered (`POST /competitions/stages/:id/end-ladder-
  cycle`, `.../advance-to-knockout`) since no automatic cycle-rollover
  scheduler exists yet (v2.3's `period.cycleLengthDays/recurring` config is
  stored but nothing consumes it automatically this phase — a reasonable,
  documented scope boundary, not a missing requirement).
- **Tests**: 49 engine unit tests (bracket seeding incl. the bye bug fix,
  round-robin scheduling, ladder swap/cascade, reach-window computation,
  score validation for every sport/preset) + 22 e2e tests against real
  Postgres (`api/test/competitions.e2e-spec.ts`): full ladder challenge →
  accept → cascade-confirm flow, reach-limit rejection, cooldown rejection,
  decline handling, non-participant rejection; bracket bye generation +
  round-to-round advancement to a champion; round-robin standings ordering.
  Caught two real bugs during this testing (see Deviations) before they
  shipped. `npm run build`, `npm test`, `npm run test:e2e`, `npm run lint`
  all clean.

### Deviations / judgment calls (flagged per CLAUDE.md's instruction)

- **Score-reporting API is reporter-relative (`{you, opp}`), not entryA/
  entryB-relative.** Caught during manual smoke testing: an early `{a, b}`
  design (matching `src/types/engine.ts`'s `Fixture.result.sets` shape)
  required the client to already know which side of the fixture they were
  — but `src/store/chat.ts`'s actual structured score-report message uses
  `SetScore { you, opp }`, reporter-relative, because that's the natural
  shape for a "report my score" UI. `POST /fixtures/:id/result` now takes
  `{you, opp}` and `ResultsService` translates it into the fixture's
  canonical entryA/entryB-relative storage using the reporter's own
  membership — matching the frontend contract Phase 6 will actually call
  this endpoint with, not the engine's internal storage shape.
- **`declinePenalty`'s decline count includes auto-expiries, not just
  explicit declines.** The doc (v2.3 §2.4) only discusses explicit
  declining/ducking; a silent non-response is the most obvious way to duck
  a challenge, so `ChallengesService.declineCountThisCycle` counts both
  `declined` and `expired` statuses toward the penalty threshold. A
  judgment call, not a contradiction — flagged rather than assumed silently.
- **"This cycle" (rematch limits, decline counts) = since the ladder Stage
  was created**, not a calendar/`period`-config-driven cycle boundary. No
  automatic cycle-rollover exists yet (see `endOfCycleFormat` above) — a
  new cycle would need a new Stage, which only happens via the organizer-
  triggered end-cycle action. Reasonable proxy until cycle rollover is
  built.
- **`resultReportingWindowHours` is not yet scheduled from anywhere** (see
  BullMQ notes above) — its trigger point (`Fixture.scheduledAt` being set)
  doesn't exist until Phase 6 wires real match scheduling through chat.
  `matchDeadlineDaysAfterAccept`'s job is the only deadline safety net live
  in Phase 3; both fall through to the same `noShowPolicy` per the doc, so
  nothing is unenforced today, just less granular than the full design.
- **Bracket byes only auto-resolve one level deep** (round 1 into round 2).
  A bye cascading through two consecutive rounds (only possible when
  `drawSize` is organizer-overridden well beyond `nextPowerOfTwo(entries)`)
  isn't handled. Rare in practice; documented rather than silently ignored.
- **Compass/Consolation/Feed-in/Double-Elim-loser-bracket and Swiss aren't
  engine-wired yet** — their config shapes exist (`BracketRules`/
  `PoolRules` variant fields), matching the "fast-follow" scope explicitly
  authorized by the brief ("Swiss, League, Box League, Team... can follow
  in a fast-follow pass"). `resolveFormatRulesConfig` rejects `formatType:
  swiss`/`team` with a clear 400 rather than silently mis-seeding them.

## Phase 4 — Community, Membership, Social graph — DONE

- **Schema fix found along the way**: `Follow`'s original compound
  `@@unique([followerId, followeeType, followeeUserId, followeeCommunityId])`
  (Phase 1) doesn't actually work — Postgres treats `NULL <> NULL`, and
  every row has a `NULL` in one of the two polymorphic FK columns
  (`followeeUserId`/`followeeCommunityId`), so the constraint would never
  catch a real duplicate. Migration `20260721170311_follow_partial_unique_
  indexes` drops it and adds two raw-SQL partial unique indexes instead
  (`WHERE followeeType = 'user'` / `= 'community'`), plus
  `FollowsService` still checks explicitly before creating. Caught by
  reasoning through the constraint, not by a failing test — worth flagging
  since it's the kind of bug that looks fine until two duplicate follows
  actually land.
- **Communities** (`api/src/communities/`): `POST /communities`, `GET
  /communities/:id`, `GET /communities/:id/members`, `POST .../join`
  (open→active, request_approval→requested, invite_only→403 self-service),
  `POST .../memberships/:id/approve|decline` (manager-only), `POST
  .../members` (manager-only direct add — the practical "invite"
  mechanism, no separate invite-token system this phase), `DELETE
  .../membership` (leave), `DELETE .../members/:userId` (manager-only
  remove), `POST .../telegram/verify-member`.
- **`TelegramVerifier`** (`communities/telegram-verifier.ts`): abstract
  class + `StubTelegramVerifier` (always returns `false`, logs a Stage-8
  TODO), bound via `{ provide: TelegramVerifier, useClass:
  StubTelegramVerifier }` in `CommunitiesModule` — Stage 8 swaps this one
  provider binding for a real Bot API `getChatMember` implementation;
  nothing else in the controller/service changes. Verified membership
  overrides `joinPolicy` entirely, including `invite_only`, per the doc's
  explicit default (v2.2 §2.3).
- **Relationships** (`api/src/social/relationships.service.ts`): one
  entity, `type: 'coaching' | 'connection'` — `partyA`/`partyB` convention
  documented in code (coaching: A=coach, B=student; connection has no
  named roles). `POST /relationships/coaching { coachUserId, studentUserId
  }` (caller must be one of the two — coaches recruit too, Coach doc §5),
  `POST /relationships/connections { targetUserId }`, `.../accept`
  (requester can't accept their own request), `.../decline`, `.../end`
  (sets `status: 'ended'` for coaching vs. `'removed'` for connection —
  same lifecycle, the doc's own per-type label), `PATCH .../visibility`
  (per-side, coaching only — connection ignores stored visibility, see
  below). One active-or-pending relationship of a given type per pair,
  enforced before creating a new request.
- **Follows** (`api/src/social/follows.service.ts`): `POST /follows
  {followeeType, followeeId}` — public user profile or any community →
  instant `active`; private profile → `pending` until the owner accepts.
  `.../accept` (owner only), `.../decline` (owner only — deletes the row,
  Instagram-style, no lingering "declined" state), `DELETE /follows/:id`
  (unfollow).
- **Two-tier profile visibility** (`social/profile-visibility.service.ts`,
  v2.3 §1.3) — the ONE shared place this is computed, per CLAUDE.md's hard
  rule: `GET /users/:id/profile` (works for an anonymous viewer too, via a
  new `OptionalJwtAuthGuard`/`OptionalCurrentUser` pair — absent/invalid
  token just leaves the viewer anonymous instead of 401ing). Public
  profiles: everyone gets the full tier. Private: none → basics (name,
  photo, sports, community memberships) · approved Follow → +
  `recentActivity` (empty array — Phase 5's Activity Engine populates it
  for real) · active Connection → + `bio`/`city`/`achievements`. Connection
  does not require also Following, per the doc.
- **Tests**: 15 new e2e tests (`api/test/social.e2e-spec.ts`) — all three
  join policies, the Telegram bridge stub's shape (correctly does NOT
  grant membership while unverified), coaching request/accept/end,
  connection request/accept/end (and the duplicate-request conflict),
  Follow on a public vs. private target, and all four visibility tiers
  end-to-end (public / none / follow / connection) including the
  "Connection alone, no Follow needed" case. `npm run build`, `npm test`,
  `npm run test:e2e`, `npm run lint` all clean.
- **Infra note**: running 4 e2e spec files that each boot a full Nest app
  (DB + Redis/BullMQ connections) concurrently under Jest's default
  parallel workers caused real timeouts under this sandbox's CPU
  contention (bcrypt hashing across many concurrent signups) — not a code
  bug. Fixed by setting `maxWorkers: 1` and `testTimeout: 30000` in
  `test/jest-e2e.json`; e2e suites now run sequentially. If e2e run time
  becomes a problem as more phases add spec files, consider a dedicated
  test-only Postgres/Redis pair instead of sharing the dev instances.

## Phase 5 — Activity Engine + Notifications — DONE

- **`ActivityModule`/`NotificationsModule` are `@Global()`**
  (`api/src/activity/`, `api/src/notifications/`) — a deliberate departure
  from every other module's explicit-import style so far. Activity
  creation and notification triggers live inside otherwise-unrelated
  services (challenges, results, relationships, memberships); routing that
  through explicit per-module imports would have recreated the exact
  circular-dependency tangle Phase 3's `DeadlinesModule`/`ChallengesModule`
  needed `forwardRef` to escape. `PrismaModule` already sets this precedent
  in the codebase. Both modules are imported once, in `AppModule`.
- **`ActivityService`** (`activity/activity.service.ts`): `create()`
  generates a permanent `EVT-XXXX` id (retries on the rare collision),
  inherits `communityId` from `competitionId`'s parent community when not
  given directly (Telegram doc §1's routing rule). Wired into every
  competition/community mutation that has a natural trigger this stage:
  `challengeIssued`/`challengeAccepted` (Phase 3's `ChallengesService`),
  `matchResult` + `rankingChanged` (ladder only — see below) on confirmed
  results (Phase 3's `ResultsService`), `membershipJoined` on every path
  that makes a `Membership` active (Phase 4's `CommunitiesService`: open
  join, manager approval, direct add, Telegram bridge). Activity types with
  no natural trigger yet — `tournamentRegistration`, `playerPromotion`,
  `achievement`, `announcement`, `poll`, `eventReminder`,
  `charterPublished` — are typed in the schema but nothing emits them
  (no registration flow, achievement system, or announcement/poll feature
  exists to emit *from*; not a gap in this phase, those features aren't
  built anywhere yet).
- **Community-scoped Telegram-fanout eligibility filter** (Telegram doc
  §7): `ActivityService.isEligibleForTelegramFanout(activityId)` — real,
  callable, unit-tested via e2e now, even though nothing consumes the
  "eligible" flag until Stage 8's actual poster exists. `true` only when
  the Activity has a `communityId` (direct or inherited) AND that
  community has a `telegramGroupId` set.
- **`NotificationsService`** (`notifications/notifications.service.ts`):
  `notify(userId, category, templateKey, params, channels)` — i18n doc §8
  template-key + params, never a baked string; checks the recipient's
  `User.notifications` category toggle (Settings) BEFORE writing anything,
  so a disabled category is a true no-op, not a suppressed-but-stored row.
  `GET /me/notifications`, `POST /me/notifications/:id/read`. Direct
  triggers wired this phase: challenge received/accepted (`category:
  'challenges'`), match result confirmed for the losing side (`category:
  'competitions'`), coaching/training request (`category: 'messages'` —
  Coach doc §5 delivers this as a structured chat message in Phase 6; this
  in-app notification is the direct-trigger half of the same event),
  connection request (`category: 'community'`), membership approved
  (`category: 'community'`). "Message received" itself isn't wired yet —
  no chat module exists until Phase 6.
- **`PushNotifier`/`TelegramNotifier`** (`notifications/push-notifier.ts`,
  `telegram-notifier.ts`): same abstract-class-plus-stub-provider pattern
  as Phase 4's `TelegramVerifier` — `StubPushNotifier` and
  `StubTelegramNotifier` log a "TODO Stage 8 / infra" line and no-op.
  Real APNs/FCM wiring is infra work (flagged, not built); real Telegram
  DM delivery needs Stage 8's live bot. Swapping either provider binding
  in `NotificationsModule` is the only change needed later.
- **Tests**: 6 new e2e tests (`api/test/activity-notifications.e2e-spec.ts`)
  — `EVT-XXXX` id format + community inheritance from a competition's
  parent, the no-communityRef-never-eligible rule, the
  has-communityRef-but-no-telegramGroupId-not-eligible case, a full
  challenge-issued notification round trip (list → mark read), the
  disabled-category suppression, and the coaching-request notification.
  `npm run build`, `npm test`, `npm run test:e2e` (43/43), `npm run lint`
  all clean.

## Phase 6 — Chat backing structured messages — DONE

- **Schema fix found before writing any code**: reading `src/store/chat.ts`
  closely against the Phase 1 spec's literal `Message { kind: text|
  structured, structuredType: schedule_proposal|score_report|
  training_request|system_line }` shape surfaced two real mismatches — the
  frontend's actual `MessageKind` is `'schedule_proposal' |
  'score_submission' | 'system'` (not `score_report`/`system_line`), and
  `ConversationType` includes `'marketplace-thread'` (hyphenated), which a
  Prisma enum value literally cannot represent. Migration
  `20260721180000_chat_message_shapes_match_frontend` fixes both: folded
  `kind`+`structuredType` into one `MessageKind` enum matching the frontend
  exactly (`text | schedule_proposal | score_submission | system |
  training_request` — `training_request` is additive, see deviations),
  and `ConversationType`'s `marketplace_thread` DB value maps to/from the
  wire value `'marketplace-thread'` at the API boundary
  (`chat/mappers.ts`, unit-tested). Also added `Message.fixtureId` (nullable
  FK to `Fixture`, not in the Phase 1 spec — see below).
- **Non-interactive migration workaround**: `prisma migrate dev` refused to
  run at all (even `--create-only`) because Prisma detected the enum-value
  removal warning and this environment is non-interactive. Worked around
  via `prisma migrate diff --from-config-datasource --to-schema
  ./prisma/schema.prisma --script` to generate the raw SQL, then hand-
  created the migration directory and applied it with a second `migrate
  dev` (which just applies pending migration files, no new diff to
  confirm). Worth knowing for any future migration that renames/removes
  enum values in this sandbox.
- **Deep integration, not a parallel shadow system**: a message born from a
  real ladder/bracket/pool challenge (Phase 3) carries `fixtureId` and
  drives the actual `Fixture` through the SAME engine services
  (`ResultsService`) — filling in a `schedule_proposal` card through chat
  really sets `Fixture.scheduledAt`/`venueId`/`court`, and posting/
  confirming a `score_submission` card really calls `submitResult`/
  `confirmResult` (validated scores, real standings updates). An ad-hoc/
  friendly match (`src/store/chat.ts`'s `reportAdHocMatch`) has no
  `fixtureId` and stays a standalone chat record, exactly as the mock
  intended — never touches any Fixture or standings.
- **Closes a Phase 3 gap**: `resultReportingWindowHours`'s BullMQ deadline
  job had no trigger point in Phase 3 (nothing set `Fixture.scheduledAt`
  yet). `MessagesService.proposeSchedule` is that trigger — once a real
  match gets scheduled through chat, the deadline job is finally scheduled
  from the agreed time, same `noShowPolicy` fallthrough as
  `matchDeadlineDaysAfterAccept`.
- **Viewer-relative score reshaping**: `score_submission` payload is stored
  canonically (`reportedByUserId` + `{reporterScore, opponentScore}` per
  set) and reshaped to `{you, opp}`/`youWon` relative to whoever is
  actually viewing at read time — not frozen from the reporter's
  perspective the way the single-mock-user frontend implicitly assumed.
  Documented as a clarification for a real multi-user backend, not a
  contradiction (same reasoning as Phase 3's `{you,opp}` decision for
  `/fixtures/:id/result`).
- **Auto-provisioning triggers wired** (v2 §6.2, Coach doc §5):
  - Challenge accepted (`ChallengesService.respondToChallenge`) → opens/
    reuses a dm between the two single-player entries' users (pairs/teams
    — multi-member entries — don't get an auto-dm this phase; a group-
    scheduling flow for doubles/team challenges is a documented fast-
    follow, not built) + posts a pending `schedule_proposal` message
    linked to the new `Fixture`.
  - Training request (`RelationshipsService.requestCoaching`) → opens/
    reuses a dm + posts a `training_request` message (a "request card,"
    Coach doc §5) with `{relationshipId, status}`; accept sets the
    message's status to `accepted` and posts a `system` line
    (`training_request_accepted`); decline sets it to `declined`; ending
    an active coaching relationship posts a `coaching_relationship_ended`
    system line — "the conversation itself never auto-deletes," per the doc.
  - Competition registration → join competition conversation: **not
    wired**, and deliberately so — no open-registration flow exists in
    this backend (Phase 3's entries are fixed at competition-creation
    time; see Phase 3's own documented scope), so there is no event to
    trigger this from. Not a gap, a consequence of an already-documented
    scope boundary.
- **`ConversationsService`/`MessagesService` are exported from a
  `@Global()` `ChatModule`** (same pattern as `ActivityModule`/
  `NotificationsModule`, Phase 5) — `ChallengesService` and
  `RelationshipsService` inject them directly without their own modules
  needing to import `ChatModule`. `ChatModule` itself imports
  `CompetitionsModule` (for `ResultsService`, now exported) and
  `DeadlinesModule` (for the resultReportingWindowHours scheduling above)
  — a one-directional dependency (Chat → Competitions) that, combined with
  Chat being global, avoids recreating Phase 3's `forwardRef` tangle.
- **Endpoints**: `GET /conversations`, `POST /conversations/dm` (coach doc
  §5's ungated "Contact"), `GET /conversations/:id`, `GET /conversations/
  :id/messages`, `POST .../messages/schedule`, `POST .../messages/score`,
  `POST .../messages/score/:messageId/confirm`.
- **Tests**: 2 unit tests for the wire-type mapper (marketplace-thread
  round trip), 4 new e2e tests
  (`api/test/chat.e2e-spec.ts`) covering the full deep-integration chain
  end to end — dm open/reuse, challenge-accepted auto-provisioning through
  chat-driven scheduling through chat-driven score submission through
  chat-driven confirmation through real cascade standings update, the
  viewer-relative score reshape (verified from both sides of the same
  message), the ad-hoc score path never touching any Fixture, and the full
  training-request lifecycle. `npm run build`, `npm test` (58/58), `npm
  run test:e2e` (47/47), `npm run lint` all clean.

## Stage 7.5 — mobile app wiring (deliverable 4a addition to the backend)

Not a new Stage 7 phase — the mobile app's Stage 7.5 wiring pass (see
repo-root `WIRING-PROGRESS.md`) found the backend had no list/search
endpoints at all and added two minimal ones rather than scoping the
Competitions tab/Alerts down to known-id-only. See `BACKEND-DONE.md`'s
"Stage 7.5 addition" section for the full writeup —
`api/src/users/me-aggregates.service.ts`, `GET /me/competitions` + `GET
/me/challenges`, 6 new e2e tests, `npm test`/`test:e2e`/`lint` all clean.

**Environment note**: `npm run build` (`nest build`) was found to
unreliably produce an empty `dist/` in this sandbox (stale
`tsconfig.build.tsbuildinfo` incremental cache surviving `deleteOutDir`) —
confirmed reproducible on unmodified pre-Stage-7.5 code, not something
this pass introduced. Workaround: delete `tsconfig.build.tsbuildinfo`
before building. `npm test`/`npm run test:e2e`/`npm run lint` were
unaffected (they don't go through `nest build`).
