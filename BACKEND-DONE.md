# BACKEND-DONE.md — Stage 7 (NestJS backend) complete

All six phases of the Stage 7 backend are done. This is the binding
contract for Stage 8 (Telegram Bot/Mini App) and Stage 9 (Admin Panel) to
build against. `BACKEND-PROGRESS.md` has the full phase-by-phase detail,
including every deviation's reasoning in context — this file is the
summary the prompt asked for at the end: what shipped, what's stubbed,
which formats are built, and every place reality diverged from
FRONTEND-DONE.md/AUTH-DONE.md's assumed contracts.

## What shipped

Backend lives in [api/](api/) — NestJS 11 + Prisma 7 (driver-adapter
pattern, `@prisma/adapter-pg`) + PostgreSQL + Redis/BullMQ, per CLAUDE.md's
locked stack decisions.

1. **Full schema** ([api/prisma/schema.prisma](api/prisma/schema.prisma))
   — every entity from the spec, plus documented additions (`Challenge`,
   `LadderLeave`, `OtpCode`, `Message.fixtureId`) found necessary while
   building the phases that needed them, each flagged where it was added.
2. **Auth** — email/mobile-OTP/Telegram signup+login+link, fully symmetric
   per Telegram doc §4. JWT access + rotating opaque refresh tokens. Real
   HMAC-SHA256 Telegram `initData` verification (genuinely testable now,
   no live bot needed — the algorithm is public).
3. **Competition Engine** — Ladder (full v2.3 §2 rules engine: reach,
   rematch/cooldown/decline enforcement, swap/cascade standings, BullMQ
   auto-expiry + no-show deadline jobs), Single Elimination (seeding,
   byes, round advancement to a champion), Round Robin (+ Group+Knockout
   composition). See "Format coverage" below for the full 18-format
   breakdown.
4. **Community & Social graph** — Membership across all three join
   policies, the Telegram membership-bridge endpoint (stubbed), Relationship
   (coaching + connection, one entity) and Follow (asymmetric,
   public-instant/private-pending), and the two-tier profile-visibility
   rule computed in one shared service.
5. **Activity Engine & Notifications** — one canonical `Activity` record
   (permanent `EVT-XXXX` id) wired into every mutation with a natural
   trigger this stage; notification fan-out with per-category Settings
   respect; the community-scoped Telegram-fanout eligibility filter, real
   and callable now even with nothing consuming it yet.
6. **Chat** — Conversation/Message CRUD matching `src/store/chat.ts`
   exactly (after fixing two real shape mismatches, see below); challenge-
   accepted and training-request auto-provisioning; structured messages
   that **actually drive** the Competition Engine (filling in a schedule
   card really schedules the Fixture; posting/confirming a score card
   really calls `ResultsService`) rather than shadowing it.

**Verification**: 89 unit tests (14 suites) + 76 e2e tests (13 suites)
against a real local Postgres (docker-compose.yml), all green as of the
Stage 8.6 pass (2026-07-27) — re-verify this count before trusting it;
it grows every stage. `npm run build`/`lint` clean at every phase
checkpoint. Manual curl-driven smoke testing caught two real bugs before
any test suite did (a bracket bye-assignment bug, and the
entryA/entryB-vs-reporter-relative score contract gap) — both fixed and
then covered by regression tests.

## Format coverage (of the 18-format catalog, v2 §2.2) — updated Stage 8.8

| Format | Status |
|---|---|
| Ladder | **Fully built** — the whole v2.3 §2 rules engine, thoroughly tested |
| Single Elimination | **Fully built** — seeding, byes, round advancement, champion |
| Round Robin | **Fully built** |
| Group Stage + Knockout | **Fully built** — pool + bracket composition, snake-seeded groups |
| League | **Built (Stage 8.7)** — `seedLeague()`, a `pool` Stage under the hood; season-scheduling fields are stored but no auto-schedule generator runs yet (`autoGenerateSchedule` is accepted, not acted on) |
| Box League | **Fully built (cross-cycle rollover added Stage 8.8)** — `seedBoxLeague()` splits entries into rating-banded `pool` Stages per box for cycle 1; `ProgressionService.closeBoxLeagueCycle()` computes final standings, promotes/relegates between adjacent boxes (pure math in `engine/box-rollover.ts`, unit-tested directly), and creates the next cycle's boxes — old cycles are archived (untouched, still readable) rather than overwritten. Manual endpoint (`POST /competitions/:id/box-league/close-cycle`, organizer-only) plus a self-perpetuating BullMQ scheduled job (`box-rollover/`, mirrors `deadlines/`'s pattern) |
| Team Competition | **Built (Stage 8.7)** — `seedTeam()`; ties paced by a `bracket` or `pool` Stage (organizer's `structureType` choice), each real tie gets nested rubber `Fixture`s via `parentFixtureId`. Rubbers for bracket rounds beyond the first are not created until that round's ties resolve (a documented fast-follow, same shape as the existing bracket-advance boundary below) |
| Challenge Series | **Built (Stage 8.7)** — a `LadderRules.variant: 'challengeSeries'`, not a separate FormatType; swaps position-swap for a cumulative points StandingPolicy (reuses `recomputePoolStandings`, no new engine code) |
| Mini Tournament | **Built (Stage 8.7)** — a pure preset (organizer's choice of Single-Elim `bracket` or `roundRobin` `pool`, no new fields), same engine as those two |
| Custom | **Built (Stage 8.7)** — `CompetitionsService.createCustom()`: `stages[0]` is seeded for real via the existing per-type seeding functions; `stages[1..]` are placeholder Stages + a `ProgressionRule` linking them, populated once the prior stage's condition is met (organizer-triggered advance — the same pattern Group+Knockout already used for its knockout phase, now generalized) |
| Double Elimination | **Fully built (Stage 8.8)** — `seedBracket()` dispatches on `variant`; winners bracket (a normal single-elim draw) + losers bracket (shaped by the shared `engine/backdraw.ts` construction, every winners round as a feed source — verified against the standard 8-team double-elim structure) + a grand-final stage created on demand once both brackets produce a champion, honoring `bracketResetOnFinal` |
| Compass Draw | **Fully built (Stage 8.8)** — a chain, not a hub: East is the main bracket; each subsequent configured direction is a fresh independent single-elim bracket seeded from the previous direction's round-1 losers only (`ProgressionService.maybeSpawnNextCompassDirection`). Topology wasn't fully pinned by v2.4 §2.3 — this chained convention is the applied default, documented in the stage 8.8 plan |
| Consolation Draw | **Fully built (Stage 8.8)** — one `main` + one `backdraw` stage, the backdraw shaped by `engine/backdraw.ts` fed from `consolationEntryRounds` (default `[1]`, degenerates to a plain bracket) |
| Feed-in Draw | **Fully built (Stage 8.8)** — same `backdraw.ts` construction as Consolation, fed from `feedInRounds` (default `[1,2]`) — the staggered-entry case, where round-2 losers join the backdraw at the computed round once its survivor count matches |
| Swiss | Config shape exists (`PoolRules` variant `swiss`) and is creatable via the UI (Stage 8.7); pairing still falls back to the same all-pairs Round Robin draw as `roundRobin` (no per-round adaptive pairing) and the Buchholz tiebreaker is a stub — both predate Stage 8.7, untouched by Stage 8.8 (out of its scope) |

`resolveFormatRulesConfig()` covers all nine format families (League/
Box/Team added Stage 8.7; `custom` is handled separately by
`CompetitionsService.createCustom()`, never reaching this function). As
of Stage 8.8 every format family in the catalog has real engine behavior
except Swiss's adaptive pairing/Buchholz tiebreaker, which remains a
documented, pre-existing stub out of Stage 8.8's scope (it wasn't part of
the bracket-family/box-league work this stage was scoped to).

## Stage 8 resolved every stub below

This table listed what Stage 7 stubbed for Stage 8 to swap in. Stage 8
(and the Stage 8.6 wiring pass) delivered all of it — `TelegramVerifier`/
`TelegramNotifier` have real implementations (`real-telegram-verifier.ts`/
`real-telegram-notifier.ts`), card rasterization + charter PDF generation
+ Telegram group posting are built and tested. See `BOT-DONE.md` for the
bot/Mini App side of this. `PushNotifier` (native mobile push) is still
a `StubPushNotifier` — that one was never Stage-8-scoped, it's general
push infra with no target stage yet.

## Deviations from FRONTEND-DONE.md / AUTH-DONE.md

Every deviation below is also documented in-place in `BACKEND-PROGRESS.md`
with full reasoning; this is the flat list the closing instruction asked
for.

**From AUTH-DONE.md:**
- `POST /auth/signup` requires `code` for email/mobile despite the
  contract table's abbreviated body — the table's own prose says
  validation happens "in the /auth/login **and /auth/signup** calls."
- `POST /auth/otp/request` is a new endpoint with no mock counterpart (the
  mock never sent anything real).
- `POST /auth/login` 404s on an unrecognized identifier instead of
  silently creating an account — the mock's opposite behavior was
  explicitly flagged as *mock-only* convenience in AUTH-DONE.md itself.
- Telegram `signup`/`link` take `initData`, not `identifier`+`code` — a
  necessarily different shape (Telegram has no OTP concept).

**From FRONTEND-DONE.md / `src/store/chat.ts` (discovered in Phase 6):**
- `Message.kind` values are `schedule_proposal | score_submission | system
  | training_request` (folding the Phase 1 spec's separate `kind`+
  `structuredType` fields into one enum) — matches the frontend's actual
  shipped `MessageKind` exactly (`score_report`/`system_line` in the
  literal Phase 1 spec text don't exist in the real frontend code;
  `training_request` is additive, no frontend UI for it yet — Coach doc §5
  describes the pattern but Stage 4/5 never built the slot).
- `ConversationType`'s `'marketplace-thread'` (hyphenated) is mapped
  to/from the DB enum's `marketplace_thread` at the API boundary — Prisma
  enum values can't contain a hyphen.
- `POST /fixtures/:id/result` and the chat score endpoints take
  reporter-relative `{you, opp}` (matching `SetScore` in `chat.ts`), not
  entryA/entryB-relative — found via manual testing, not assumed upfront.

**Additive, not contradicting, either contract:**
- `SessionUser`-shape fields (`initials`, `tone`) are computed and stored
  server-side, ported byte-for-byte from `src/store/auth.ts`'s own helper
  functions, so API responses match the frontend's field-for-field
  contract without the client recomputing anything.
- `Entry.name`/`rating`, `Fixture.court`/`round`, `Result.winnerEntryId`
  are additive beyond the Phase 1 spec's literal field lists, mirroring
  `src/types/engine.ts`'s frontend shapes.

## Schema corrections found while building (not deviations from a
frontend contract — internal bugs caught and fixed)

- `Follow`'s original compound unique constraint didn't work (Postgres
  treats `NULL <> NULL`; every row has a `NULL` in one of its two
  polymorphic FK columns) — replaced with two partial unique indexes.
- A bracket-seeding bug where round-1 byes were awarded to the wrong slot
  (would have eliminated top seeds instead of advancing them for free) —
  caught by the engine's own unit tests before it ever ran against a real
  request.

## Explicitly out of scope this stage (per the brief's own MVP boundaries)

No payments, no lesson marketplace, no AI coaching, no academy management
(Coach doc §7) — no code, no stubs. No natural-language bot parsing
(Telegram doc §3.2) — not applicable to this backend-only stage anyway.
No automatic ladder cycle-rollover scheduler (`period.cycleLengthDays/
recurring` is stored config but nothing reads it automatically yet —
cycle-ending is organizer-triggered via `POST /competitions/stages/:id/
end-ladder-cycle`). No open public-registration flow into a running
competition (entries are fixed at creation time) — this is why
"competition registration → join competition conversation" (one of Phase
6's three named auto-provisioning triggers) wasn't wired: there's no
registration event to trigger it from.

## Local dev environment

`docker-compose.yml` at the repo root — Postgres 16 + Redis 7. `api/.env`
(gitignored) / `api/.env.example` (committed) for config. `npx prisma
migrate dev` + `npx prisma db seed` (seeds `SportConfig`: tennis/padel/
pickleball) to stand up a fresh dev database.

## Stage 7.5 addition — `GET /me/competitions`, `GET /me/challenges`

While wiring the mobile app to this backend (see `WIRING-PROGRESS.md`),
the Competitions tab (Needs-you/Playing/Organizing) and Alerts had no way
to discover what belongs to the caller — this backend shipped Stage 7
with **no list/search endpoints at all**, only create-and-fetch-by-id.
Added two minimal read aggregates (`api/src/users/me-aggregates.service.ts`,
wired into the existing `UsersController`, since it already owns the
`/me/*` namespace):

- `GET /me/competitions` (JWT) — competitions where the caller is
  `createdByUserId` (`role: 'organizer'`) or has an `Entry` in any stage
  (`role: 'player'`, or `'both'` if also the organizer). Lightweight
  per-item shape (id, name, sportId, formatType, communityId, role, stage
  summaries) — full detail still comes from the existing `GET
  /competitions/:id`.
- `GET /me/challenges?status=` (JWT) — `Challenge` rows where the caller
  is a member of `challengerEntry`/`challengedEntry`, with `direction:
  'incoming'|'outgoing'` and the opponent's name/entry id resolved
  server-side.

Both resolve `Entry.memberUserIds` (a JSON string array, not a relation
table) by fetching rows and filtering in application code — matching
every other existing read of that field in this codebase
(`challenges.service.ts`, `results.service.ts`), not a new pattern. Fine
at this stage's data volumes; a real "my entries" index would be the
right fix if this ever needs to scale. 6 new e2e tests
(`api/test/me-aggregates.e2e-spec.ts`), `npm test`/e2e/lint all clean.

Deliberately minimal, not a general search/list feature for every
resource — `GET /communities` (Stage 7.5 deliverable 5a) is the other
addition in this family:

- `GET /communities?search=&sport=` (public) — public communities only, a
  name substring match, and an in-application-code `sports` filter (same
  Json-array read pattern as `me-aggregates.service.ts`), capped at 50
  results. Not a general search engine. 4 new e2e tests
  (`api/test/communities-list.e2e-spec.ts`).

## Stage 8.6 additions — `GET /activities`, sport-config cleanup

Two backend changes came out of the pre-Stage-9 verification pass'
remediation plan (`VERIFICATION-REPORT.md`):

- **`GET /activities`** (JWT, `ActivityController`) — the Home feed's real
  data source, closing the gap CLAUDE.md's architecture led with ("ONE
  Activity record is the source of truth for mobile feed cards") but that
  was never actually true in practice (no list endpoint existed at all).
  `ActivityService.listMyFeed()` returns Activities the caller is
  entitled to see: community-scoped (any Activity with a `communityId` is
  visible to an ACTIVE member of that community) plus own-participation
  for personal/friendly matches (`communityId: null`, visible only to the
  Entry members the payload references) — resolved via the same
  `Entry.memberUserIds` app-code `.includes()` convention as
  `me-aggregates.service.ts`, not a new pattern. Cursor-paginated on
  `createdAt` (`before`/`limit` query params). Only `matchResult`/
  `challengeIssued`/`challengeAccepted` are returned — the same three
  types `getCardData()` already supported, since those are the only ones
  with a frontend card component; `getCardData()`'s body was extracted
  into a shared `buildCardData()` so the two don't duplicate the
  participant-resolution logic.
- **`score-validation.ts` / `charter.tsx` no longer branch on
  `config.sport`** — both had `if (config.sport === 'tennis' ...)`, an
  explicit "sport is configuration, never code" violation flagged by the
  verification pass. `scoring-format.ts` now exposes
  `resolveScoringRules()`, a sport-keyed **data table**
  (`{ [S in SportId]: ... }`, not an if/switch) that derives the generic
  parameters (`model: 'sets' | 'points'`, `unitsToWin`, `isProSet`,
  `matchTiebreakDecider`, `pointsToWin`, `winBy2`) both consumers actually
  need — adding a fourth sport is one new table entry, not a branch
  anywhere else. Behavior is unchanged; only the dispatch mechanism moved.

## Stage 8.7 additions — League/Box/Team/Custom/Challenge Series schema + engine, `GET /me/communities-managed`

- **`FormatType` enum**: `league`, `box`, `custom` added (`team` and
  `swiss` already existed; `swiss` as a top-level formatType stays
  unused/vestigial — Swiss is `{ formatType: 'pool', variant: 'swiss' }`,
  per `resolve.ts`).
- **New format-rules files**, each with a `default*Rules()` preset
  matching v2.4's field tables exactly: `league-rules.ts`,
  `box-league-rules.ts`, `team-rules.ts` (`rubbers` default resolved from
  `SportConfig.entryShapes.team`, a data table added to `prisma/seed.ts`
  per sport — padel is all-doubles, tennis/pickleball are 2 singles + 1
  doubles — never a sport conditional). `ladder-rules.ts` gained an
  optional `variant?: 'standard' | 'challengeSeries'` +
  `pointsPerWin`/`pointsPerLoss`.
- **`seeding.service.ts`**: `seedLeague()`/`seedBoxLeague()`/`seedTeam()`.
  Box League seeds one `pool` Stage per rating-banded box (via the
  existing `assignGroups()` snake-draft helper); Team seeds ties via
  either the existing bracket or round-robin pairing logic depending on
  `structureType`, then creates nested rubber `Fixture`s
  (`parentFixtureId`) per real (non-bye) tie — the schema's self-
  referential Fixture nesting, unused since Stage 7, used for the first
  time.
- **`competitions.service.ts`**: `createCustom()` — a parallel path to
  `create()` for `formatType: 'custom'`. Seeds `stages[0]` for real via
  the existing per-type seeding dispatch; `stages[1..]` are created as
  placeholder Stage rows + a `ProgressionRule` linking them to the
  previous stage, using the organizer-supplied `fromCondition`
  (`top-n-exit`/`winner-advances`) — generalizes the pattern
  `ProgressionService`'s `endLadderCycleWithTopNKnockout`/
  `advancePoolToKnockout` already used for Ladder's end-of-cycle and
  Group+Knockout's knockout phase, rather than inventing a new one.
- **`results.service.ts`**: one new branch — `stage.type === 'ladder' &&
  ladderRules.variant === 'challengeSeries'` calls
  `standings.recomputePoolStandings()` (already stage-type-agnostic)
  instead of `applyLadderMatchResult()`'s position-swap. No changes to
  the existing swap/cascade path.
- **`GET /me/communities-managed`** (`MeAggregatesService.
  getMyManagedCommunities()`) — communities where the caller has an
  active `manager` Membership. Backs the frontend creation flow's entry
  gate (Stage 8.7 frontend: only an active community manager can reach
  the format picker).
- **Migration** `20260727200932_format_types_league_box_team_custom` —
  the `FormatType` enum addition; no other schema changes (every other
  Stage 8.7 field lives in the existing `formatRulesConfig`/
  `scoringFormatConfig` JSON columns).
- Tests: 5 new e2e cases in `competitions.e2e-spec.ts` (League, Box
  League, Team incl. rubber-count assertions, Challenge Series' points
  StandingPolicy, Custom's stages[0]-only creation) — 89/89 unit + 81/81
  e2e (76 baseline + 5 new).
- **Known, unchanged gaps** (pre-existing, not touched this stage): the
  four Bracket sub-variants' routing logic (double-elim loser bracket,
  compass/consolation/feed-in routing) and Swiss's adaptive pairing +
  Buchholz tiebreaker remain stubs — see the Format coverage table
  above. Box League's cross-cycle promote/relegate rollover and League's
  `autoGenerateSchedule` are accepted config with no engine behavior yet
  (documented fast-follows, same pattern as the above).

## Stage 8.8 additions — bracket-family engine truth + Box League rollover

Closed the two gaps Stage 8.7 explicitly deferred: the four Bracket
sub-variants' routing and Box League's cross-cycle rollover. No new
`FormatType`/`Stage.type`/Prisma models — everything composes on the
existing five primitives, via `Stage.config` JSON bookkeeping only
(zero migrations this stage).

- **`engine/backdraw.ts`** (new) — the one shared "backdraw" construction
  Double Elimination's losers bracket, Consolation, and Feed-in all
  reduce to at different feed-round configurations: given `drawSize` and
  a set of winners-round "feed sources", computes the backdraw's static
  round shape and the slot-level routing (which backdraw match a
  winners-round loser drops into, how backdraw winners advance). Verified
  against the standard 8-team double-elim losers bracket shape (2/2/1/1
  matches across 4 rounds) and conservation (entrants − 1 = total
  matches) as the primary correctness checks. Unit-tested directly
  (`backdraw.spec.ts`, 17 cases).
- **`seeding.service.ts`**: `seedBracket()` now dispatches on
  `rules.variant` internally (never a `formatType`/`variant` branch
  upstream). Double Elimination creates `winners`+`losers` stages up
  front (losers pre-shelled via `backdraw.ts` with every winners round as
  a feed source); Compass creates only the first configured direction
  (later directions spawn lazily); Consolation/Feed-in create `main`+
  `backdraw` stages. The pre-8.8 single-elim shell-building code (round-1
  pairings + later-round shells + bye auto-resolution) was extracted into
  a shared, now-public `createSingleEliminationShells()` — reused by
  plain Single Elim, DE's winners bracket, and each Compass direction; no
  duplicated bracket-shell logic anywhere in the file.
- **`progression.service.ts`**: `advanceBracketFixture` (replaces
  `advanceBracketWinner` as `ResultsService`'s call site, now also
  receiving the loser) dispatches purely on
  `Stage.config.bracketSection` — winner advance, loser routing into the
  paired losers/backdraw stage, on-demand grand-final creation, and
  `bracketResetOnFinal`'s reset-match handling for DE; round-1-loser
  collection + lazy next-direction spawning for Compass. New
  `closeBoxLeagueCycle()`/`closeBoxLeagueCycleSystem()` (see below).
- **`engine/box-rollover.ts`** (new) — pure promote/relegate math (top
  `promoteCount` of each non-top box up, bottom `relegateCount` of each
  non-bottom box down, everyone else stays; top box has no promotion
  target, bottom box has no relegation target; a box smaller than
  promoteCount + relegateCount degrades gracefully without
  double-counting an entry). Unit-tested directly (7 cases) — the first
  spec file `progression.service.ts` has ever had.
- **`seeding.service.ts`**: `seedBoxLeague()` tags each box Stage with
  `cycleNumber: 1`. New `createBoxCycleStage()` builds a cycle from a
  *previous* cycle's Entry ids — **copies** the Entry rows (same pattern
  `ProgressionService.createBracketFromEntries` already used for Ladder's
  `topNKnockout`), because `StandingEntry.entryId` is globally unique — a
  new cycle can't attach a second `StandingEntry` to the same Entry row.
  This differs from the bracket family's Entry-sharing (which never
  creates `StandingEntry` rows), a real constraint discovered mid-
  implementation, not a design inconsistency.
- **`closeBoxLeagueCycle`** (`POST /competitions/:id/box-league/close-
  cycle`, organizer-only, checked against `Competition.createdByUserId`)
  computes final per-box standings (`recomputePoolStandings`, defensive
  re-check), runs the promote/relegate math, creates the next cycle's box
  Stages, and records one `ProgressionRule` audit edge per box. Old
  Stages are left untouched — archived by default, still readable via
  `GET /competitions/:id`.
- **`box-rollover/`** (new module, mirrors `deadlines/`'s BullMQ pattern
  exactly) — scheduled at Box League creation time for `cycleLengthDays`
  out. The processor re-checks the current cycle before acting: if a
  manual close-cycle already advanced past what it expected, it re-arms
  against the actual current cycle (rather than dying), so automatic
  rollover keeps working after a manual close; on a normal fire it
  performs the rollover itself and immediately schedules the next
  cycle's end — only the very first job (scheduled from
  `CompetitionsService.create()`) needs an external trigger.
- **Grep guard**: `grep -rn "formatType ===" api/src/competitions/
  seeding.service.ts progression.service.ts results/results.service.ts`
  returns zero hits — all bracket-family and box-rollover dispatch is on
  `Stage.type`/`Stage.config` structural data, mirroring the `sport ===`
  guard's discipline.
- Tests: `backdraw.spec.ts` (17 cases), `box-rollover.spec.ts` (7 cases),
  5 new e2e `describe` blocks (Double Elimination — full 8-draw
  simulation incl. a forced bracket-reset; Compass — East/West with
  West's seeding verified; Consolation; Feed-in — the staggered-entry
  path; Box League cycle rollover — promote/relegate assertions +
  archived-cycle readability + a non-organizer 403 check) —
  113/113 unit (89 baseline + 24 new) + 86/86 e2e (81 baseline + 5 new).
- Found and fixed a pre-existing flaky e2e test in passing (unrelated to
  this stage's own work): the Stage 8.7 Challenge Series test used
  `seedingMethod` (a `BracketRules` field) instead of `LadderRules`'
  actual `initialSeeding` field, so it silently kept the default
  `randomDraw` seeding and failed ~50% of the time depending on random
  seed order. Fixed to `initialSeeding: 'organizerManualSeed'`.
- **Known, unchanged gap**: Swiss's adaptive pairing + Buchholz
  tiebreaker remain stubs — genuinely out of this stage's scope (not part
  of the bracket family or Box League).

## Stage 8.9 additions — registration join/leave + non-ladder score reporting

Closed the two gaps Stage 8.8's own resolution explicitly surfaced: no
endpoint existed for a player to join/leave a competition after
creation, and the Fixtures list's only reporting surface was chat-driven
(ladder only). One migration (`Entry.status`/`createdAt`/`updatedAt`);
everything else composes on the existing five primitives and the
already-generic `POST /fixtures/:id/result[/confirm|/dispute]`
endpoints (Stage 7, previously only reached via the ladder chat
wrapper).

- **`EntryStatus` enum** (`active`/`pending`/`waitlisted`/`withdrawn`) —
  `pending` = awaiting organizer approval (approval mode, not counted
  toward capacity/fixtures); `waitlisted` = capacity full, queued by
  `createdAt`; `withdrawn` = kept, not deleted, so historical
  Fixture/Result references stay valid. `Competition.registrationConfig`
  gains an optional `invitedUserIds: string[]` inside the existing Json
  column, organizer-maintained — no schema change.
- **New `api/src/competitions/registration/`** (`RegistrationService`/
  `RegistrationController`) — `join`/`leave`/`approve`/`decline`/`invite`.
  `getRegistrationContext()` resolves which stage(s) of a competition are
  currently open to new registrants (Box League counts capacity across
  every current-cycle box but places a new entrant into whichever has
  the fewest active entries) and dispatches per-format backfill:
  - Ladder: `StandingsService.insertLateJoinEntry()` — `lateJoinPolicy`
    (`appendToBottom`/`insertByRating`), enforced for the first time
    (previously documented-but-unenforced, no join-after-creation path
    existed to enforce it from).
  - Pool/League/Box/Swiss/Team-pool: `SeedingService.addEntryToPoolStage`/
    `addTeamEntryToPoolStage()` — pairs the new entry against every other
    `active` entry, the join-time extension of the same
    `createRoundRobinFixtures` pairing primitive.
  - Bracket/Team-bracket: `SeedingService.fillBracketByeIfAvailable()` —
    finds a round-1 bye fixture whose auto-advanced winner hasn't played
    downstream yet, reverts it to `pending`, deletes its walkover
    `Result`, un-propagates the slot it fed — the literal reverse of
    `createSingleEliminationShells`'s bye-resolution. No open bye → join
    rejected/waitlisted rather than silently accepted (bracket draws have
    no generic "insert a player" operation beyond reclaiming a bye).
  - Withdrawal: ladder cancels open/accepted challenges
    (`ChallengesService.withdrawFromLadder`) and permanently excludes the
    entry from reach/challengeability (`getChallengeableEntries` now
    filters `entry.status: 'active'`); every other format forfeits the
    entry's undecided fixtures as a walkover via
    `ProgressionService.withdrawEntryFixtures`/`awardWalkover`. Box
    League rollover (`closeBoxLeagueCycleSystem`) now excludes withdrawn
    entries from promote/relegate math.
  - `tournamentRegistration` (declared in `ActivityType` since Stage 7,
    zero prior call sites) fires on every activation; `GET /activities`
    and its Home feed card now support it.
- **Shared progression dispatch, extracted**:
  `ProgressionService.applyStageProgression(stage, fixtureId, winner,
  loser)` — the exact dispatch `ResultsService.confirmResult` used to run
  inline, now the one implementation shared by a real confirmed result,
  `maybeResolveTeamTie` (below), and `awardWalkover` (registration
  withdrawal's forfeit path).
- **Team rubber/tie collision bug, fixed**: rubber (child) `Fixture`s
  share their tie stage's `round`-number space (`round: rubberIndex`,
  1/2/3...), which collided with tie round numbers in every
  `{stageId, round}` bracket/pool query — a rubber's confirmed result
  could have corrupted bracket slot routing or pool standings. Fixed by
  adding `parentFixtureId: null` to every such query in
  `progression.service.ts`/`standings.service.ts`. Never previously
  exercised (no rubber had ever reached a confirmed result before this
  stage), so never previously caught.
- **`ProgressionService.maybeResolveTeamTie(tieFixtureId)`** — Team's
  tie-result derivation (v2.4 §5), genuinely missing before this stage.
  `ResultsService.confirmResult` now branches on `fixture.parentFixtureId`
  — a rubber never dispatches bracket/pool progression directly, it calls
  this instead. Evaluates `TeamRules.tieDecisionRule` against confirmed
  rubbers only; `mostRubbersWon` gets an early-decision shortcut (a
  clinched majority even with rubbers unplayed, per the brief);
  `aggregateSets`/`aggregateGames` require every rubber played (a
  documented boundary — an "already guaranteed" shortcut for those would
  need each rubber's maximum possible remaining sets/games under the
  scoring format). Fires the same `matchResult` Activity + loser-notify
  convention `confirmResult` itself uses, once at the tie level.
- **`ResultsService.organizerOverride(fixtureId, organizerUserId,
  sets)`** + `POST /fixtures/:id/result/override` — organizer-only,
  canonical entryA/entryB-relative sets (no "reporter" side). Scoped
  boundary enforced on both this and `disputeResult`: neither is
  available once a result has genuinely confirmed — confirmation is the
  point standings/bracket state already propagated from, and reversing
  that cascade is out of this stage's scope. This is the first real
  consumer `Result.disputedAt` has ever had (previously a documented
  no-op, same as ladder's `noShowPolicy: organizerReview`).
- **Notifications** (both via the two pre-existing pathways —
  `ActivityService.create`/`NotificationsService.notify` — never a third):
  `submitResult` notifies the opponent (`notif_result_awaiting_confirmation`,
  since the non-chat surface has no thread to render a confirm prompt
  in, unlike the ladder chat flow's inline gate); `disputeResult`
  notifies the organizer (`notif_result_disputed`); every registration
  transition notifies the relevant party
  (`notif_registration_requested/approved/declined/joined/waitlist_promoted`).
- **Bug found and fixed via the Item 3 live simulation**: `seedTeam`'s
  bracket branch built round 1 with its own inline pairing loop that
  never auto-resolved byes (unlike every other bracket seeding path,
  which all share `createSingleEliminationShells`) — a bye fixture sat
  at `status: 'pending'` instead of `'walkover'`, silently breaking
  registration join's bye-fill for any Team bracket with an odd team
  count. Fixed by reusing the shared shell-builder instead of the
  duplicated logic.
- **Discovered, not fixed (documented boundary)**: `CompetitionsService.
  createCustom()`'s `stages[1..]` placeholders + their `customComposition`
  `ProgressionRule` are never consumed by any code path — the only real
  generic "advance a pool stage to a knockout" mechanism
  (`advancePoolToKnockout`) works against any pool stage regardless of
  variant but creates a **new** bracket stage rather than populating the
  existing placeholder. Surfaced by Item 3's Custom simulation; a real
  gap in Stage 8.7's original Custom composition, not introduced by 8.9.
- Tests: `registration.e2e-spec.ts` (10 cases — every registration mode,
  capacity/waitlist, one per-format backfill check), `reporting.e2e-spec.ts`
  (6 cases — confirm/dispute round-trip, Team tie resolution incl. the
  collision-bug regression check, organizer override incl. the
  confirmed-result rejection boundary, League/Custom progression-trigger
  coverage), `simulation.e2e-spec.ts` (4 cases — a live, narrated
  multi-format simulation: League/Box League/Team/Custom). 113/113 unit +
  106/106 e2e (86 baseline + 20 new). Both grep guards
  (`sport ===`; `formatType ===` in seeding/progression/results) clean.
  Bot suite unaffected (40/40, untouched this stage).
