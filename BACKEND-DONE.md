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

**Verification**: 58 unit tests + 47 e2e tests against a real local
Postgres (docker-compose.yml), all green. `npm run build`/`lint` clean at
every phase checkpoint. Manual curl-driven smoke testing caught two real
bugs before any test suite did (a bracket bye-assignment bug, and the
entryA/entryB-vs-reporter-relative score contract gap) — both fixed and
then covered by regression tests.

## Format coverage (of the 18-format catalog, v2 §2.2)

| Format | Status |
|---|---|
| Ladder | **Fully built** — the whole v2.3 §2 rules engine, thoroughly tested (this was the explicit priority) |
| Single Elimination | **Fully built** — seeding, byes, round advancement, champion |
| Round Robin | **Fully built** |
| Group Stage + Knockout | **Fully built** — pool + bracket composition, snake-seeded groups |
| Double Elimination | Config shape exists (`bracketResetOnFinal`); loser-bracket routing **not engine-wired** |
| Compass Draw | Config shape exists (`compassDirections`); **not engine-wired** |
| Consolation Draw | Config shape exists (`consolationEntryRounds`); **not engine-wired** |
| Feed-in Draw | Config shape exists (`feedInRounds`); **not engine-wired** |
| Swiss | Config shape exists (typed in `PoolRules`); **not engine-wired** |
| League | Not built — reuses Round Robin's fields per the doc, needs season-scheduling logic |
| Box League | Not built — reuses Round Robin's fields per the doc, needs box-cycle logic |
| Team Competition | Not built — needs the `rubbers`/tie-decision engine logic |
| Mini Tournament | Not built — is a Single-Elim/Round-Robin preset per the doc, trivial once prioritized |
| Challenge Series | Not built — is Ladder's rules minus `resultUpdateMode` plus points, per the doc |
| Custom | Not built — no fixed rules form by design; needs the stage-composition UI's backend counterpart |

`resolveFormatRulesConfig()` rejects `formatType: swiss`/`team` (and any
other un-wired format) with a clear 400, rather than silently mis-seeding
them — a real guard, not a documentation-only boundary. Bringing the
remaining 11 formats up is a scoped, incremental task per format: the
config shapes and validation are largely ready (`api/src/competitions/
format-rules/`); each needs its own seeding logic
(`api/src/competitions/seeding.service.ts`) and, where relevant, its own
progression logic (`progression.service.ts`).

## What's stubbed for Stage 8

Every stub follows the same shape — an abstract class + a `Stub*`
provider, bound in exactly one place, so Stage 8 swaps one provider
binding per interface and nothing else changes:

| Interface | File | Stage 8 needs |
|---|---|---|
| `TelegramVerifier` | `api/src/communities/telegram-verifier.ts` | Real Bot API `getChatMember()` call for the membership bridge (Telegram doc §2.3) |
| `TelegramNotifier` | `api/src/notifications/telegram-notifier.ts` | Real bot DM delivery for the notification pipeline |
| `PushNotifier` | `api/src/notifications/push-notifier.ts` | Real APNs/FCM wiring — this one isn't Stage-8-specific, it's general push infra, flagged separately |
| Telegram signup/login `initData` | `api/src/auth/telegram-auth.service.ts` | Nothing to swap — the verification algorithm is already real; Stage 8 just needs to supply a real `TELEGRAM_BOT_TOKEN` and have the Mini App actually send `initData` |
| Card rasterization | Not started | Headless (Puppeteer/Playwright) rendering of the same React card component — Telegram doc §5, explicitly Stage 8 scope |
| Charter PDF generation | Not started | `charterPublished` Activity type exists in the schema/enum; the PDF renderer itself is explicitly Stage 8 scope (v2.3 §3) |
| Card + caption posting to Telegram groups | Not started | `ActivityService.isEligibleForTelegramFanout()` is real and tested — the actual poster that consumes that flag is Stage 8 |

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
