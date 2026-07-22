# WIRING-PROGRESS.md — Stage 7.5 (wire mobile app to real backend)

Tracks phase-by-phase progress so this can resume cleanly across sessions.
See CLAUDE.md for the full brief and the plan approved at the start of this
stage. Update after every commit.

## Pre-flight

- Backend verified running locally: `docker compose up -d` (repo root)
  started `rally-app-postgres-1` + `rally-app-redis-1` cleanly.
- Read `BACKEND-DONE.md`, `BACKEND-PROGRESS.md`, `AUTH-DONE.md`,
  `FRONTEND-DONE.md` in full, plus `src/store/auth.ts`, `src/store/chat.ts`,
  and surveyed the full API surface (`api/src/**/*.controller.ts` + DTOs)
  and the frontend's competition/alerts/explore/auth/settings call sites.
- **Found before starting**: `chat.ts`'s `MessageKind`/`SetScore` already
  match BACKEND-DONE.md's documented real shapes
  (`schedule_proposal|score_submission|system`, `{you,opp}`) — no rename
  needed, contrary to what the brief implied might still be pending.
- **Found before starting**: the backend has no list/search endpoints
  (`GET /me/competitions`, `GET /communities` list — neither exists).
  Decided with the user: add a minimal, targeted set of new read endpoints
  to `api/` rather than scope the wired screens down to known-id-only.
  Documented in the plan; each addition gets its own doc update below.

## Deliverable 1 — API client foundation — DONE

- `src/api/client.ts` — `apiFetch<T>()` against `EXPO_PUBLIC_API_URL`,
  in-memory access token, `expo-secure-store`-backed refresh token
  (`rally.refreshToken`), single-flight refresh-on-401 with one retry,
  `registerAuthFailureHandler()` hook for auth.ts to wire itself in without
  a circular import.
- `src/api/types.ts` — hand-typed against the real controllers/DTOs (no
  `@nestjs/swagger` anywhere in `api/src`, confirmed by grep — hand-typing
  is the only option). Two date encodings noted in the file header: mapped
  responses use epoch-ms numbers, raw Prisma-row responses use ISO strings.
- `src/api/errors.ts` — `ApiError` distinguishing `status: 0` (network-
  level failure) from validation (`fieldErrors: string[]`) from a plain
  `HttpException` message, matching the two JSON shapes `main.ts`'s
  (filter-less) global `ValidationPipe` actually produces.
- `src/store/toast.ts` + `ui.tsx`'s new `Toast`/`ToastHost` — network
  errors auto-toast (i18n key stored, translated at render, never a frozen
  string); validation errors are left for callers to render inline via the
  existing `TextField.error` prop. `ToastHost` mounted once in
  `app/_layout.tsx`.
- `npx expo install expo-secure-store` — SDK-aligned install, config
  plugin auto-registered in `app.json`.
- `.env.example` (`EXPO_PUBLIC_API_URL`), `.env`/`.env.*.local` added to
  root `.gitignore` (was missing entirely). README gets a "Backend" setup
  section (docker compose → migrate/seed → start:dev → app `.env` → LAN-IP/
  tunnel guidance).

**Pre-existing bug fixed in passing**: root `tsconfig.json` had no
`exclude`, so `npm run typecheck` was sweeping up `api/test/*.e2e-spec.ts`
(Jest globals, untyped at the root level) — broken since Stage 7 Phase 4
added those files, nobody caught it because the backend's own quality gate
is `api/`'s separate `npm run build`. Added `"exclude": ["node_modules",
"api/**"]`. Not a Stage 7.5 deviation from any contract, just a latent gate
gap fixed so `npm run typecheck` is meaningful again.

**Verification**: `npm run typecheck` clean, `npx expo-doctor` 18/18.
**Could not get a rendered browser screenshot** — reproduced the exact
same pre-existing sandbox limitation AUTH-DONE.md documented for Stage 6
(`web-font asset request never resolves, useFonts() never settles, app
sits on splash indefinitely`): Metro bundles cleanly (1044 modules, no
errors), `expo-doctor` passes, but the browser tab hangs and never paints.
Confirmed via the network tab exactly as AUTH-DONE.md's note describes.
Not something this stage introduced — verified by typecheck + doctor +
careful code review instead, same as Stage 6 did.

## Deliverable 2 — Auth wiring — DONE

- `src/store/auth.ts` rewritten: `requestOtp`/`signupEmail`/`signupMobile`/
  `login`/`logout`/`resetPassword`/`deleteAccount`/`linkAuthMethod`/
  `unlinkAuthMethod`/`completeOnboarding` all call the real backend now;
  every profile-setting setter (`updateName`, `updateAvatar`,
  `setProfileVisibility`, `setCoachVisibility`, `setChallengePolicy`,
  `setNotificationPref`, `setCalendarSystemPref`, `setUserLocale`) funnels
  through one `patchMe()` helper → `PATCH /me`. Deleted `initialsFor`/
  `toneFor` (server now computes and returns them — confirmed
  field-for-field byte match against `SessionUserDto`).
- **Judgment call, flagged rather than silently resolved**: the plan said
  "delete `accountBook`/`knownIdentifiers`", but Telegram signup/login/link
  stay fully mocked per this deliverable's own scope, and AUTH-DONE.md's
  documented Telegram behavior ("a second 'Continue with Telegram' always
  finds the same demo account") genuinely needs *some* local identity
  cache to hold. Kept `accountBook`/`knownIdentifiers`, but re-scoped them
  to Telegram-mock use only — nothing in the real (email/mobile/link) path
  reads or writes them anymore. Documented in the file's own header
  comment, not just here.
- **Real bug caught and fixed before it shipped**: a mock-Telegram session
  has no real access token (nothing was ever sent to `/auth/*`). Without a
  fix, any Settings edit (name, avatar, visibility, notifications,
  calendar, locale) or onboarding-completion by a Telegram-mock user would
  hit a JWT-guarded endpoint with no token, 401, and trip the interceptor's
  refresh-then-force-logout path — silently logging the user out just for
  editing their name. Fixed two ways: (1) `apiFetch` now only takes the
  refresh-and-logout branch on a 401 if a token was actually attached to
  the *specific request* that got the 401 (captured before the fetch, not
  re-read after) — a request that never carried a token had no session to
  expire; (2) `patchMe`/`completeOnboarding` check `getAccessToken()` and
  apply the patch locally (matching Stage 6's original mock behavior)
  instead of calling `/me` at all when there's no token. **Known remaining
  gap, deliberately not built around**: a Telegram-mock user attempting to
  *link* a real email/mobile method, or delete their (nonexistent
  server-side) account, will hit a clean 401/network-style failure rather
  than succeeding — there is no real backend account to attach a method to
  or delete. This is inherent to "Telegram stays mocked while everything
  else is real," same tension AUTH-DONE.md/BACKEND-DONE.md already
  flagged; Stage 8 resolves it for real once Telegram auth is real.
- `app/otp.tsx`'s `mode==='signup'` still doesn't call `/auth/signup` — it
  carries `{code, identifier, method}` forward to `profile-setup.tsx` →
  `terms.tsx`, which makes the real call once name+password are collected
  (no separate "verify code" endpoint exists). A bad/expired code now
  surfaces as an inline error at the "Create account" step. Login/link
  modes call the real endpoint directly from `otp.tsx`; a `404` (no
  account) shows the new "No account found — sign up instead?" copy with a
  link back to signup, per BACKEND-DONE.md's documented login-vs-mock
  deviation.
- New i18n keys this deliverable (`auth_code_error`, `otp_no_account_message`,
  `otp_no_account_cta`), all five locales, same commit.

**Verified against the real local backend via curl** (not just typecheck —
the full request/response cycle): `POST /auth/otp/request` → real code
logged by `OtpService` → `POST /auth/signup` → `GET /me` → `POST
/auth/login` with an unrequested-OTP identifier (401 "no active code") →
`POST /auth/otp/request` + `POST /auth/login` with a never-signed-up
identifier (**404**, confirms the `otp.tsx` no-account branch fires on the
right status) → `POST /auth/login` with a wrong code (401 "Incorrect
code", confirms it lands in the generic `auth_code_error` branch, not
`notFound`) → `POST /auth/refresh` (rotates both tokens, matches
`TokenPair`) → `PATCH /me` → `PATCH /me/onboarding` → `POST /auth/link`
(mobile) → `DELETE /auth/methods/mobile` → `DELETE /me` → `POST
/auth/logout`. Every response shape matched `src/api/types.ts` exactly.

**Backend behavior discovered during this verification** (documented, not
silently coded around): `PATCH /me` does **not** deep-merge the
`notifications` sub-object — sending `{"notifications":{"messages":false}}`
directly replaces the whole object, dropping the other three categories.
`setNotificationPref` already sidesteps this correctly by sending the full
merged `notifications` object (existing values + the one changed key), not
a bare single-key patch — verified via curl that the merged-object pattern
round-trips correctly. Anyone calling `PATCH /me` with a truly partial
`notifications` object directly (bypassing the store) would lose data —
worth a real backend-side fix in a future pass (this stage doesn't touch
`api/`'s existing endpoints, only adds new ones per deliverables 4a/5a).

**Environment quirk found while starting the backend for this
verification** (not a Stage 7.5 code issue — confirmed reproducible on
unmodified `api/` code, same category as the already-documented Docker
pull slowness / browser font-block): in this sandbox, `npm run build`
(`nest build`, with `deleteOutDir: true`) reliably produces an **empty
`dist/`** — no error, no output. Root cause: a stale/mismatched
`tsconfig.build.tsbuildinfo` incremental-build cache convinces a
subsequent plain `tsc` invocation that output is already up to date, even
right after `nest build` deletes `dist/`. Workaround used for this
session's manual verification: `rm tsconfig.build.tsbuildinfo && npx tsc
-p tsconfig.build.json && node dist/main.js` — reliably produces a working
`dist/main.js`. `npm run start:dev` (the documented normal dev command)
was not confirmed working in this sandbox; anyone hitting an empty
`dist/`/`MODULE_NOT_FOUND: dist/main` locally should try this workaround
before assuming their own change broke the build.

## Deliverable 3 — Chat wiring — DONE

- `src/store/chat.ts`: `fetchConversations`/`fetchMessages` (`GET
  /conversations`, `GET /conversations/:id/messages`), `openOrCreateDm`
  (`POST /conversations/dm`), `proposeSchedule`/`postScore`/`confirmScore`
  (real schedule/score endpoints), `reportAdHocMatch` (dm + score in
  sequence — matches BACKEND-PROGRESS.md Phase 6's "ad-hoc has no
  fixtureId, stays a standalone chat record"), `respondToTraining` (calls
  `/relationships/:id/accept|decline` — no dedicated confirm endpoint for
  this kind, so it refetches messages afterward to pick up the server-side
  status flip + system line). `MessageKind` gained `'text'`/
  `'training_request'` (wire-valid, additive); added `TrainingRequestBubble`
  to `src/components/chat.tsx` + wired into `app/chat/[id].tsx` even though
  its trigger (deliverable 5d's "Request to train" button) doesn't exist
  yet — safe to ship ahead of the trigger, confirmed by testing the
  accept/decline calls directly.
- **`resolveContact()` — a real gap found while wiring, fixed before it
  shipped**: real conversations reference real backend user ids that the
  existing `findPerson()` mock registry has never heard of (it only knows
  the 8 hardcoded `OPPONENTS` + whatever `explore.tsx` registered) —
  without a fix, every real dm/thread would render blank or crash on
  `findPerson(id)!`. Added `resolveContact()`: check the mock registry
  first, else fetch `GET /users/:id/profile` (always includes
  name/initials/tone, in every visibility tier) and register the result.
  `fetchConversations` resolves every conversation's contact(s) before
  updating state, so rendering stays synchronous.
- Replaced the hardcoded `'me'` literal in `chat.ts` (Partner Finder
  actions) and `explore.tsx` (3 call sites) with the real authenticated
  user's id — the exact follow-up AUTH-DONE.md flagged and deferred to
  this stage.
- **Merge, not replace, on fetch**: `conversations`/`messages` fetched
  from the server are merged into local state rather than replacing it —
  Partner Finder's group-conversation creation (`acceptApplicant`) stays
  entirely local (no `PartnerRequest` model/endpoint exists on the backend
  at all, confirmed — this was always documented as "fully client-side/
  mock," out of this stage's scope), and a wholesale replace on every
  refetch would wipe those demo threads out of the inbox.
- **Dropped `hasConflict`/`BUSY_SLOTS` outright**, not deferred — there is
  no venue-booking-conflict endpoint anywhere in the API surface to defer
  TO; it was demo data with no real backend counterpart. Removed from
  `chat.ts` and `app/challenge/schedule.tsx`'s conflict-guard UI.

### Real dependency discovered while implementing this file — resequenced, not silently cut

`createChallenge`/`respondToChallenge`/`pendingChallenges` were planned for
this deliverable but **moved to deliverable 4b**: a real Challenge is
scoped to a ladder Stage's Entry ids (`POST /stages/:stageId/challenges
{challengerEntryId, challengedEntryId}`), not a bare opponent user id.
`app/challenge/pick-opponent.tsx`'s flat mock `OPPONENTS` list has no
concept of "which competition/stage" at all — issuing a real challenge
needs deliverable 4's real ladder Entry data (tapping a challengeable
opponent row inside the real `LadderView`), not a global picker. Kept
`createChallenge`/`respondToChallenge`/`pendingChallenges` as unchanged
mock for now, comment updated to flag the deferral.

**A second, related gap surfaced by the same reasoning**: there is no real
user-directory/search endpoint anywhere (confirmed — Explore's own
universal search has the identical gap, never built in Stage 7 either per
FRONTEND-DONE.md, and wasn't part of the minimal-endpoints scope the user
approved). `app/challenge/pick-opponent.tsx`'s "who do you want to
challenge/report a friendly match against" picker therefore has **no real
data source to switch to** even after deliverable 4 — it stays a clearly-
mocked demo screen. `openOrCreateDm`/`reportAdHocMatch` are correctly
wired for real now (verified via curl below) — they just don't yet have a
real target-user picker feeding them one; `coach/[id].tsx`'s "Contact"
button has the same shape of gap (mock `COACHES` array) until deliverable
5 makes coach/profile data real.

**Verified against the real local backend via curl**: created two real
accounts (`chat-a@rally.dev`, `chat-b@rally.dev`) → `POST /conversations/dm`
→ `GET /users/:id/profile` (confirms `resolveContact`'s exact data source)
→ `POST .../messages/score` as A → `GET .../messages` as B (confirmed the
viewer-relative reshape: A sees `{you:6,opp:3}`, B sees the same set as
`{you:3,opp:6}`, both `youWon` flipped correctly) → `POST
.../messages/score/:id/confirm` as B → `GET /conversations` as A (list).
Every response matched `src/api/types.ts` exactly.

## Deliverable 4 — Competition Engine

Status: DONE (4a, 4b, 4c, 4d all complete)

### 4a — backend: GET /me/competitions, GET /me/challenges — DONE

`api/src/users/me-aggregates.service.ts` + two new `UsersController`
routes (full writeup in `BACKEND-DONE.md`'s "Stage 7.5 addition" section
and `BACKEND-PROGRESS.md`). 6 new e2e tests
(`api/test/me-aggregates.e2e-spec.ts`). Verified live via curl against the
running dev server (not just the test suite) after restarting it on the
new build.

**Verification**: `npx tsc --noEmit -p tsconfig.build.json` clean, `npm
test` 58/58, `npm run test:e2e` 53/53 (47 existing + 6 new), `npx eslint`
clean (one prettier auto-fix pass). `npm run build`/`nest build` itself
still unreliable in this sandbox (see the environment note in
`BACKEND-PROGRESS.md`) — used `rm tsconfig.build.tsbuildinfo && npx tsc -p
tsconfig.build.json` to produce a working `dist/main.js` and restarted the
live server on it; confirmed `GET /me/competitions`/`GET /me/challenges`
respond correctly (200, matching shape) against a real logged-in user.
### 4b — ladder.tsx restructuring + competition.tsx sections — DONE

- `src/store/competitions.ts` (new): `fetchMine`/`fetchMyChallenges` (the
  4a endpoints), `fetchCompetition` (lazy, cached by id), `fetchChallengeable`,
  `issueChallenge`, `respondToChallenge` (refetches `myChallenges` after),
  `createCompetition` (used by deliverable 4c).
- `src/components/ladder.tsx` rewritten: `LadderView({competitionId,
  stageId})` instead of reading module-level `STANDINGS`/`ENTRIES`/
  `UPCOMING_FIXTURES`/`YOU_ENTRY_ID`. Real challenge-issuing affordance on
  challengeable rows (`GET /stages/:id/challengeable` drives which rows
  show the button — no client-side reimplementation of reach/cooldown/
  rematch rules). This is the exact capability deliverable 3 deferred here
  specifically because it needed real Stage/Entry data.
- **Two things the mock had with no real backend data, dropped rather than
  faked**: rank movement/trend and recent-form dots (`StandingEntry` is a
  current-snapshot row — `rank`, `points`, `record.{wins,losses}` — no
  rank-history table exists anywhere on the backend; movement always
  renders flat, form-dots column is empty) and the 6-week rank sparkline
  (dropped outright, nothing to chart). Fixed `StandingEntry`'s type in
  `src/api/types.ts` to match reality (`record: Json`, not top-level
  `wins`/`losses` — caught by testing against the real create-competition
  response, not assumed).
- Added `initialsFromName`/`toneFromSeed` to `ui.tsx` — real Entries (and
  later, community members/other profiles) don't come with precomputed
  initials/tone the way `SessionUser` does; relocated the exact logic
  `src/store/auth.ts` used pre-Stage-7.5 rather than reinventing it.
- `src/components/competition.tsx` rewritten: `NeedsYou` now merges two
  real sources — incoming pending `Challenge`s (`GET /me/challenges`,
  Accept/Decline call `respondToChallenge`) and pending `schedule_proposal`
  messages in real conversations (unchanged concept from Stage 3, now real
  data, and fixed a latent bug in passing: it used to call `findOpponent`,
  which only ever resolved the 8 hardcoded mock `OPPONENTS` — switched to
  `findPerson`, which also checks `resolveContact`'s real-profile cache).
  `Playing`/`Organizing` now list from `GET /me/competitions` filtered by
  role; the format-filter chip row now filters those lists by real
  `formatType` (`fmt_leagues`/`fmt_team`/`fmt_box` correctly show nothing —
  no wired formatType exists for them yet, honest rather than empty-by-
  accident). **Discover strip dropped outright** (not deferred) — there is
  no competition-discovery/search endpoint in this backend at all, a mock
  list would be demo data with nothing behind it. History unchanged
  (already just a static empty-state card).

### Real product-shape consequence — removed the standalone "Challenge" create-menu option

`app/create.tsx`'s "Challenge" option (→ `pick-opponent.tsx` → deleted
`confirm.tsx`) is gone. A real Challenge is scoped to a ladder Stage's
Entry ids, and there's no real user-directory to pick a global target
from anyway (`OPPONENTS` is a documented mock) — challenging now happens
inline from a real ladder's Rankings rows, where the eligible-opponent
list is real. Keeping the old menu entry would either duplicate that flow
or silently 404/400 against the real backend, which is worse than
removing it. `app/challenge/confirm.tsx` deleted (its only caller);
`pick-opponent.tsx` simplified to its one remaining real caller
(`mode: 'report'`, still sourced from the mock `OPPONENTS` list — a
documented gap, not fixed here, same reasoning as deliverable 3's
`reportAdHocMatch` note). `src/store/chat.ts`'s mock
`createChallenge`/`respondToChallenge`/`pendingChallenges` are **kept
exactly as-is** — confirmed still needed by `src/components/feed.tsx`'s
Home-feed "simulate opponent accepts/declines" demo card, which is Stage 2
mock functionality entirely out of this stage's scope.

**Verified against the real local backend via curl, full chain**: created
a real ladder competition (2 real accounts) → `GET /me/competitions`
(`role: 'both'`) → `GET /stages/:id/challengeable` → issued a real
challenge → `GET /me/challenges` (`direction: 'incoming'`, correct
opponent name) → accepted it → confirmed the real auto-provisioned dm
(reused the existing one from deliverable 3's testing, not a duplicate)
now carries a real pending `schedule_proposal` message — exactly what
`NeedsYou`'s schedule-needed branch renders. Every response matched
`src/api/types.ts`.

**Verification**: `npm run typecheck` clean, `npx expo-doctor` 18/18.
Same pre-existing browser-preview font-block limitation as prior
deliverables — verified via code review + the curl chain above instead.
### 4c — New competition flow + format gate — DONE

- `app/competition/new.tsx` (new): format-tile picker (15 tiles — the
  exact rows of BACKEND-DONE.md's "Format coverage" table, not an
  invented 18-count; only Ladder/Single Elimination/Round Robin/Group
  Stage+Knockout map to a real `{formatType, variant}` and are enabled —
  the other 11 render disabled with a "Coming soon" badge, reading
  straight off the same catalog array so the gate can't silently drift
  from what the backend actually seeds correctly) → name + sport + entries
  → `POST /competitions` with the resolved default rules preset (no
  rules-editing UI this stage, per the scope call in the Context section
  at the top of this file).
- Wired `app/create.tsx`'s "New competition" option to the real route
  (was `Alert.alert(coming_soon)`).
- **Entries has a real, documented gap, not silently smoothed over**:
  there's no user-directory/search endpoint anywhere (same gap already
  flagged for Explore/chat/coach-contact), and competition entries are
  fixed at creation time — no join-after flow exists on the backend. The
  organizer is always entry #1; additional real players can only be added
  by pasting their raw user id. Not a polished flow, but honest about why.
  A solo (organizer-only) creation asks for confirmation first rather than
  silently allowing a degenerate 1-entry ladder/bracket.

**Verified against the real local backend via curl, the exact request
shape the screen sends for each enabled format**: Single Elimination
(`bracket`/`single`) — creates, auto-walkover-advances the lone entry
correctly; Round Robin (`pool`/`roundRobin`) — creates; Group
Stage+Knockout (`pool`/`groupKnockout`) — creates. Confirmed the negative
case too: `formatType: 'team'` (a disabled tile) still correctly 400s at
the backend regardless — the frontend gate and the backend's own guard
agree, belt-and-suspenders rather than the frontend being the only thing
standing between a user and a broken creation.
### 4d — Alerts real wiring — DONE

- `src/components/alerts.tsx` rewritten: incoming pending challenges
  (`GET /me/challenges`, same store as deliverable 4b/competition.tsx's
  Needs-you) with real Accept/Decline via `respondToChallenge`. New/
  Earlier grouping now uses the real `createdAt` timestamp (24h cutoff)
  instead of a mock `minutesAgo` field.
- **Dropped, not faked**: `like`/`comment`/`mention`/`reminder`/
  `birthday`/`opponent_available` — zero backend data source for any of
  these (grepped every `notifications.notify(` call site in `api/src`;
  the Activity/Notification Engine only ever emits challenge/result/
  relationship/membership events).
- **`friend_request` dropped too — a real gap found while wiring, not a
  simplification I chose upfront**: my plan assumed `GET /follows/
  followers?followeeType=user&followeeId=<me>` filtered to
  `status==='pending'` would surface incoming follow requests. Tested
  against the real backend and got back an empty array even with a
  genuinely pending Follow row in Postgres — read
  `api/src/social/follows.service.ts`'s `listFollowers()` and found it
  hardcodes `status: 'active'` in the query. There is no endpoint
  anywhere that lists pending follow requests targeting a user; accept/
  decline endpoints exist but nothing surfaces which ids need one. Built
  and then **deleted** a `src/store/social.ts` scaffold once this became
  clear — shipping a `fetchPendingFollowers()` that always returns empty
  would be exactly the "misleading success" this stage has been avoiding
  elsewhere. Adding a 4th backend endpoint wasn't part of the minimal-
  endpoints scope already agreed (`GET /me/competitions`, `GET
  /me/challenges`, `GET /communities`) — flagged here for a future pass
  rather than silently expanding that agreement.

**Verified against the real local backend via curl**: issued a fresh
challenge, confirmed it appears in `GET /me/challenges` (matching what
Alerts renders), declined it, confirmed `GET /me/challenges?status=
pending` no longer lists it — both the Accept and Decline paths exercised
end to end (Accept was already verified in deliverable 4b's testing).

## Deliverable 5 — Community, Relationship, Follow

Status: DONE (5a, 5b, 5c, 5d all complete)

### 5a — backend: GET /communities list/search — DONE

- `CommunitiesService.list(search?, sport?)` + `GET /communities` on the
  existing `CommunitiesController` (full writeup in `BACKEND-DONE.md`'s
  Stage 7.5 addition section). Public communities only, name substring
  match, `sports` (Json array) filtered in application code post-fetch —
  same pattern as `me-aggregates.service.ts`, not a new one. 4 new e2e
  tests (`api/test/communities-list.e2e-spec.ts`): public listing works
  unauthenticated, substring search, sport filter, private communities
  correctly excluded.

**Verification**: `npx tsc --noEmit -p tsconfig.build.json` clean, `npm
test` 58/58, `npm run test:e2e` 57/57 (53 prior + 4 new), `npx eslint`
clean (one prettier auto-fix pass). Verified live via curl against the
running dev server after restarting it on the new build: created a real
community, confirmed unauthenticated list/search/sport-filter all return
the exact `Community` shape `src/api/types.ts` expects.
### 5b — app/profile/[userId].tsx + Follow/Connect — DONE

- `app/profile/[userId].tsx` (new): the open follow-up carried forward
  from FRONTEND-DONE.md → AUTH-DONE.md ("no route exists yet for any
  profile but your own... this is next in line"). Modeled on
  `app/coach/[id].tsx`'s sheet layout. Renders exactly the four tiers
  `GET /users/:id/profile` returns (v2.3 §1.3) — `none`/`follow` show
  basics only, `public`/`connection` show the full tier — nothing
  reinterpreted, the shape maps directly.
- `src/store/social.ts` (new): `fetchProfile`, `fetchFollowing`/
  `fetchConnections` (the caller's own full lists — implicitly scoped
  server-side, confirmed by reading `relationships.controller.ts`),
  `follow`/`unfollow`, `requestConnection`. **Neither the profile endpoint
  nor the follow/connect endpoints tell you "am I already following/
  connected to this specific person"** — there's no per-target lookup:
  the screen cross-references the caller's own lists by
  `followeeUserId`/`partyA·BId` client-side. Found this by reading the
  actual response shapes, not assumed.
- Follow and Connect are independent buttons (per the doc), each with
  real tri-state labels (Follow/Requested/Following,
  Connect/Requested/Connected) reflecting the real `Follow.status`/
  `Relationship.status`.
- **Real entry point added, not left unreachable**: a freshly-built route
  is dead code without something linking to it, and — same recurring gap
  — there's no user directory to browse from. Added the one place in the
  app that already has a real userId on hand: tapping a non-"you" row in
  a real ladder's Rankings (`src/components/ladder.tsx`'s `RankRowItem`,
  player-type entries only) now navigates to `/profile/[userId]`.
  Deliverable 5c's community member list will be a second real entry
  point.

**Verified against the real local backend via curl, the exact cross-
reference chain the screen relies on**: viewed a private profile with no
relationship yet (`tier: 'none'`, confirmed `communities`/`sports` still
present per the doc's "basics" tier) → requested a connection → accepted
it from the other side → re-viewed the profile (`tier: 'connection'`,
confirmed `bio`/`city`/`achievements` now present) → confirmed `GET
/follows/following` and `GET /relationships?type=connection` return
exactly the shapes the screen cross-references. Follow's public-vs-
private instant-active-vs-pending behavior was already verified in
deliverable 4d's investigation.
### 5c — Community page + Explore Clubs wiring — DONE

- `app/community/[id].tsx` (new): the other open follow-up carried
  forward since AUTH-DONE.md ("still no Community/Membership screens
  exist"). `src/store/community.ts` (new): same "no per-target lookup"
  shape as `social.ts` — cross-references `GET /communities/:id/members`
  at both `status=active` and `status=requested` to derive the caller's
  own membership state (neither `GET /communities/:id` nor the join
  response says "am I already a member"). Join button reflects the real
  `joinPolicy` tri-state (open → instant/"Member", request_approval →
  "Requested" until approved, invite_only → disabled); member list taps
  through to deliverable 5b's profile route (the second real entry point
  promised there).
- Explore's Clubs section (`src/components/explore.tsx`) swaps the
  3-item mock `CLUBS` array for `GET /communities?search=` — the one
  section in this file that now calls a real endpoint (debounced query
  effect, same shell everything else already had) while every other
  Explore section stays local mock, unchanged, matching the plan's scope
  (only Clubs was in scope, not full universal search). Subtitle changed
  from `city · distanceKm` (real `Community` has neither field) to the
  sports list; all three render sites (search-section preview, "see all"
  filtered view, zero-state suggested shelf) now navigate to
  `/community/[id]` on tap — previously the only Explore section with no
  `onPress` at all.

**Verified against the real local backend via curl, the exact cross-
reference the page relies on**: created a `request_approval` community,
joined from a second account (`status: 'requested'`, correctly absent
from the `status=active` members query, correctly present in
`status=requested`) — confirms the join/requested-vs-active distinction
the screen's `isActive`/`isRequested` derivation depends on. The
open-community instant-active path and `GET /communities` search/filter
were already verified in deliverable 5a's testing.
### 5d — Coach training-request CTA — DONE

- `app/coach/[id].tsx`: added "Request to train" (Coach doc §5) calling
  the real `POST /relationships/coaching {coachUserId, studentUserId}` —
  genuinely new, no frontend UI ever existed for this (BACKEND-PROGRESS.md's
  own Phase 6 note: "training_request is additive, no frontend UI for it
  yet"). The backend auto-provisions the dm + `training_request` message
  server-side; on success the screen refetches conversations and opens
  the resulting thread. "Contact" stays a plain dm, now visually secondary
  (`ghost`) under the new primary CTA. `src/store/social.ts` gained
  `requestCoaching`. Same documented gap as "Contact" (deliverable 3):
  `COACHES` is still a mock array with no real backend id, so both
  buttons 404 against the real backend until a real coach directory
  exists — not new here, Explore's own gap.
- **Real bug caught by testing this end to end, not guessed**: the
  `system` message key the backend posts on accept (`training_request_
  accepted`) and on ending a coaching relationship
  (`coaching_relationship_ended`) had **no i18n translation anywhere** —
  `SystemBubble` would have rendered the raw key as fallback text to the
  user. Added both keys, all five locales (the accept one confirmed live;
  the "ended" one added proactively since the backend already emits it
  and the same bug would otherwise resurface the moment anything calls
  `POST /relationships/:id/end`, even though no "End coaching" UI exists
  yet to trigger it from this stage).

**Verified against the real local backend via curl, the full round
trip**: A requests coaching from B → real dm+`training_request` message
appears (`status: 'pending'`) → B accepts the relationship → A refetches
messages and confirms `training.status` flips to `'accepted'` **and** a
real `system` message with key `training_request_accepted` appears —
exactly what `TrainingRequestBubble`/`SystemBubble` render, and exactly
where the missing-translation bug above was actually caught (the fallback
would have shown literally as the untranslated key).

## Deliverable 6 — Final verification — DONE

- Ran the full backend suite one final time after all 15 commits: `npm
  test` 58/58, `npm run test:e2e` 57/57, `npx eslint` clean,
  `npx tsc --noEmit -p tsconfig.build.json` clean. Frontend: `npm run
  typecheck` clean, `npx expo-doctor` 18/18.
- **Token refresh survives a forced access-token expiry**: temporarily
  set `JWT_ACCESS_TTL=5s` in `api/.env` (gitignored, not committed),
  restarted the server, confirmed the exact sequence `apiFetch`'s
  interceptor performs — expired-token request → 401 → `POST
  /auth/refresh` with the still-valid refresh token → new pair → retried
  request with the new access token succeeds. Restored `15m` and
  restarted again afterward.
- **"Coming soon" formats confirmed un-creatable at both layers**: the
  frontend gate (deliverable 4c) was already belt-and-suspenders — the
  disabled `team` formatType still 400s at the real backend regardless of
  whether the frontend gate is bypassed.
- **i18n/RTL audit** (scripted, in lieu of a live walkthrough — see below):
  zero `marginLeft/Right`/`paddingLeft/Right`/literal `left`/`right` style
  keys in any file touched this stage (outside the one pre-existing,
  already-correct `I18nManager.isRTL` pattern in `ladder.tsx`); zero hex
  colors outside `tokens.ts`; all five locale blocks carry exactly the
  same 378 keys (no repeat of Stage 6's German-block-omission bug); every
  `t()` call site across the entire `app/`+`src/` tree — including
  dynamic-key patterns — resolves in all five locales, zero misses.
- **Browser preview re-confirmed still broken**, unchanged from the
  documented Stage 6 limitation: re-tested at both the start (deliverable
  1) and the end of this stage — Metro bundles cleanly, `expo-doctor`
  passes, but the page never paints (`useFonts()` never resolves). Not
  something this stage introduced or could fix; verified every screen's
  real data path via live backend curl-testing instead throughout every
  deliverable above, which is real API-contract verification but not a
  substitute for an actual on-device visual pass — flagged plainly in
  `APP-BACKEND-WIRED.md` rather than claimed as done.
- Wrote `APP-BACKEND-WIRED.md` (repo root) — the closing summary: what's
  real vs. still mocked, all 10 new deviations/gaps found while wiring,
  and the full verification record.

This closes Stage 7.5. 15 commits across 6 numbered deliverables (4 and 5
each split into a/b/c/d sub-parts, each independently tested and
committed). Every deliverable's real-backend behavior was verified live
via curl against the actual running dev server, not just typechecked or
unit-tested — see each deliverable's section above for the specific
request/response chains exercised.
