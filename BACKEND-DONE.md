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

## Format coverage (of the 18-format catalog, v2 §2.2) — updated Stage 8.7

| Format | Status |
|---|---|
| Ladder | **Fully built** — the whole v2.3 §2 rules engine, thoroughly tested |
| Single Elimination | **Fully built** — seeding, byes, round advancement, champion |
| Round Robin | **Fully built** |
| Group Stage + Knockout | **Fully built** — pool + bracket composition, snake-seeded groups |
| League | **Built (Stage 8.7)** — `seedLeague()`, a `pool` Stage under the hood; season-scheduling fields are stored but no auto-schedule generator runs yet (`autoGenerateSchedule` is accepted, not acted on) |
| Box League | **Built (Stage 8.7)** — `seedBoxLeague()` splits entries into rating-banded `pool` Stages, one per box, for the current cycle; cross-cycle promote/relegate rollover is a documented fast-follow, not built (no automatic or organizer-triggered "advance cycle" endpoint exists yet) |
| Team Competition | **Built (Stage 8.7)** — `seedTeam()`; ties paced by a `bracket` or `pool` Stage (organizer's `structureType` choice), each real tie gets nested rubber `Fixture`s via `parentFixtureId`. Rubbers for bracket rounds beyond the first are not created until that round's ties resolve (a documented fast-follow, same shape as the existing bracket-advance boundary below) |
| Challenge Series | **Built (Stage 8.7)** — a `LadderRules.variant: 'challengeSeries'`, not a separate FormatType; swaps position-swap for a cumulative points StandingPolicy (reuses `recomputePoolStandings`, no new engine code) |
| Mini Tournament | **Built (Stage 8.7)** — a pure preset (organizer's choice of Single-Elim `bracket` or `roundRobin` `pool`, no new fields), same engine as those two |
| Custom | **Built (Stage 8.7)** — `CompetitionsService.createCustom()`: `stages[0]` is seeded for real via the existing per-type seeding functions; `stages[1..]` are placeholder Stages + a `ProgressionRule` linking them, populated once the prior stage's condition is met (organizer-triggered advance — the same pattern Group+Knockout already used for its knockout phase, now generalized) |
| Double Elimination | Config shape exists (`bracketResetOnFinal`) and is now **creatable via the UI (Stage 8.7)**, but loser-bracket routing is **still not engine-wired** — `seedBracket()` doesn't branch on `variant` at all beyond `groupKnockout`, so a "Double Elimination" competition currently seeds and plays out as a plain single-elimination bracket. This predates Stage 8.7 (already documented here); Stage 8.7's brief scoped only the shared creation form for the Bracket family, not new bracket engine logic — so this gap is now UI-reachable where it was previously blocked by a disabled tile |
| Compass Draw | Same as Double Elimination — config shape (`compassDirections`) creatable via the UI, routing **not engine-wired** |
| Consolation Draw | Same as Double Elimination — config shape (`consolationEntryRounds`) creatable via the UI, routing **not engine-wired** |
| Feed-in Draw | Same as Double Elimination — config shape (`feedInRounds`) creatable via the UI, routing **not engine-wired** |
| Swiss | Config shape exists (`PoolRules` variant `swiss`) and is creatable via the UI (Stage 8.7); pairing still falls back to the same all-pairs Round Robin draw as `roundRobin` (no per-round adaptive pairing) and the Buchholz tiebreaker is a stub — both predate Stage 8.7 |

`resolveFormatRulesConfig()` now covers all nine format families (League/
Box/Team added Stage 8.7; `custom` is handled separately by
`CompetitionsService.createCustom()`, never reaching this function). The
remaining gap is exclusively the four Bracket sub-variants' routing logic
and Swiss's adaptive pairing/Buchholz — pure engine work, no schema or
creation-flow changes needed; tracked as a fast-follow, not a Stage 8.7
regression (the config/UI was always going to ship ahead of that engine
work per the stage brief's own scope guard).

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
