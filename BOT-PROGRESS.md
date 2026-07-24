# BOT-PROGRESS.md — Stage 8 (Telegram Bot/Mini App)

Tracks phase-by-phase progress so this can resume cleanly across sessions.
See CLAUDE.md for the full brief. Update after every commit.

## Pre-flight

- Read `BACKEND-DONE.md`, `WIRING-PROGRESS.md`, `APP-BACKEND-WIRED.md` in
  full, plus `docs/rally-telegram-architecture-v2.2.md` §3/§13.
- Verified backend + app still run against each other: `docker compose up
  -d` (already running), `npx prisma migrate deploy` (no pending
  migrations), `npm test` 58/58, `npm run test:e2e` 57/57, `npm run
  typecheck` clean (frontend), `npx expo-doctor` 17/18 (1 network-fetch
  check fails in this sandbox — pre-existing environment restriction, not a
  code issue).
- **Found at session start**: two uncommitted loose ends predating this
  stage — `app/_layout.tsx` had a leftover `TEMP-TEST-BYPASS` debug hack
  (already reverted by the time I checked, no diff remained) and
  CLAUDE.md + the three v2.2/v2.3/v2.4 docs were modified/untracked but
  legitimate. Committed as a docs-update prerequisite (see git log) before
  starting deliverable 1.
- **Concurrent session encountered mid-deliverable-1**: another session
  was actively editing `api/src/auth/{auth.controller,auth.service,otp
  .service}.ts` and several e2e specs (changing `POST /auth/otp/request`
  from 204 to 200 + `{devCode}` in the body) plus mobile auth screens,
  live, while this session was working. Confirmed with the user this was
  expected/another active session — paused touching anything
  auth-adjacent, held commits until it settled (it committed cleanly as
  "Fix login: surface OTP dev code" + "Fix back navigation in pre-auth
  flow"), and re-verified my own new files against the updated contract
  before proceeding. No conflicts; 68/68 e2e green after.

## Deliverable 1 — backend: GET /users/search, GET /venues/:id/availability

- `api/src/users/users.service.ts` — `search(q?, role?)`: name substring
  match (case-insensitive) + optional `RoleType` filter, capped at 20,
  same shape/pattern as `CommunitiesService.list()`. `GET /users/search` on
  `UsersController` (JWT-guarded, matching the controller's existing
  class-level guard). Not a general search feature — just enough to
  resolve a name to a user id for the Mini App's pickers (deliverable 6).
- **No `Venue` entity exists anywhere in the schema** (confirmed by reading
  the full `schema.prisma` — `Fixture.venueId`/`court` are free UGC
  strings, matching the frontend's local `VENUES` mock ids). Built the
  "or equivalent" the brief allowed for: `api/src/venues/` (new module) —
  `GET /venues/:venueId/availability?date=` reads real busy slots straight
  off `Fixture` rows (`scheduledAt`/`venueId`/`court`, status
  `scheduled`/`played`) for that venueId + calendar day. Public (no auth —
  same posture as `GET /communities`), read-only, single-day scope.
- Wired into the app now (not deferred to deliverable 6, per the brief):
  `app/challenge/schedule.tsx` fetches availability for the selected
  venue+day and blocks Confirm with the existing `schedule_conflict` i18n
  string if the picked hour+court is already busy — real data instead of
  the dropped `hasConflict`/`BUSY_SLOTS` mock.
- Tests: `api/test/user-search.e2e-spec.ts` (4 cases — auth required, name
  match, role filter, invalid role → 400), `api/test/
  venue-availability.e2e-spec.ts` (3 cases — public, invalid date → 400,
  real busy-slot read against a real Fixture row). `npx tsc --noEmit -p
  tsconfig.build.json` clean.

## Deliverable 2 — bot service skeleton + auth bridge

- `bot/` at the repo root (sibling of `api/`): grammY (locked), TypeScript,
  long-polling for local dev (`bot.start()`; webhook mode noted in
  `bot/README.md` as a one-line production change, not built now).
  `bot/src/config.ts` (env), `bot/src/api-client.ts` (thin fetch wrapper —
  `callApi`/`callApiAsUser`, mirrors `src/api/client.ts`'s shape),
  `bot/src/bot.ts` (Bot instance + error handler + a `/ping` health-check
  standing in for deliverable 5's real `/start`), `bot/src/index.ts`
  (entrypoint + SIGINT/SIGTERM shutdown).
- **Real gap found and closed, not stubbed**: every bot flow that acts "as"
  a specific Telegram user (Accept/Decline, `/competitions`, `/needs`, the
  membership-bridge deep link) needs a real Rally JWT for that user. A
  Telegram Bot API update's `ctx.from.id` is already authentic (grammY/
  Telegram's own polling/webhook channel guarantees it, unlike the Mini
  App's `initData` which needs its own HMAC check) — what was missing was
  a bridge from "this Telegram user id" to "a real JWT." Added
  `POST /auth/telegram/bot-session` (`api/src/auth/bot-session.controller
  .ts`, new file — did not modify `auth.controller.ts`/`auth.service.ts`
  to avoid the concurrent session's active edits there), gated by a
  shared-secret `BotServiceTokenGuard` (`X-Bot-Service-Token` header
  matched against `BOT_SERVICE_TOKEN`, new **optional** env var so
  existing `.env` files without it still validate). Reuses the existing
  `SessionService.issue()` — no new JWT logic. `bot/src/api-client.ts`'s
  `getUserSession()` calls this, with a short in-memory cache (5 min, well
  under the 15m access-TTL) so a burst of button taps doesn't create a new
  `Session` row per tap.
- Tests: `api/test/bot-session.e2e-spec.ts` (4 cases — no token → 401,
  wrong token → 401, unlinked telegram id → 404, real linked user → mints
  a working session, verified by calling `GET /me` with the minted token).
- **Not yet live-tested against a real bot token** — the user will supply
  a BotFather token when we reach deliverable 3/5's live-test steps, per
  the plan agreed at the start of this phase. `npm install` in `bot/`
  completed clean; `npx tsc --noEmit` clean on both `bot/` and `api/`;
  `npm run test:e2e` 68/68 (11 suites) after registering `VenuesModule` in
  `AppModule` (caught missing from the deliverable 1 commit, fixed in a
  follow-up commit).

## Deliverable 3 — real TelegramVerifier (membership bridge)

- `api/src/communities/real-telegram-verifier.ts`: calls the Bot API's
  `getChatMember` directly (needs the same `TELEGRAM_BOT_TOKEN` the bot
  service uses — the bot must actually be a member of the group to query
  it). Never throws on ambiguous/failed lookups (bad token, bot not in the
  group, unknown ids) — every failure resolves to `false`, matching
  `StubTelegramVerifier`'s safe-by-default posture, since granting
  membership is a one-way door (overrides `joinPolicy` entirely, including
  invite-only). Handles all six `getChatMember` statuses, including
  `restricted`'s `is_member` flag. Swapped into
  `CommunitiesModule`'s provider binding — only that one line changed, per
  the interface's whole design intent.
- `api/test/social.e2e-spec.ts`'s existing Telegram-bridge test now
  overrides `TelegramVerifier` back to the stub for that suite — it tests
  the endpoint's shape/auth against fake ids, not live Telegram
  connectivity (that's `real-telegram-verifier.spec.ts`'s job, plus the
  manual live test below). Updated its stale "until Stage 8" comment.
- `bot/src/handlers/start.ts`: `/start join_<communityId>` (the deep-link
  payload from the community's pinned group message) resolves the acting
  Telegram user's Rally session, calls the real verify-member endpoint,
  and replies with the result — all decision-making stays backend-side.
  Split into a pure `resolveStartReply()` + a thin grammY-wiring
  `registerStartHandler()` so the branching (unlinked account → 404 →
  link-first message; verified/not-verified; generic error) is
  unit-testable without a live grammY Context.
- **Found while wiring, not assumed upfront**: CLAUDE.md's i18n hard rule
  ("zero hardcoded strings, ever... Bot-native strings included") applies
  to the bot service too, not just the mobile app. Built `bot/src/i18n.ts`
  — a small standalone locale table (the bot is a separate Node process,
  can't import `src/i18n/index.ts`) covering the 5 strings this deliverable
  needs, all five locales. Replies render in the acting user's real
  `user.locale` once a Rally session resolves; only the pre-link "you're
  not linked yet" message and the plain `/start` fallback (no Rally
  session to read a real locale from yet) fall back to a best-effort guess
  from Telegram's `language_code`.
- Tests: `real-telegram-verifier.spec.ts` (9 cases — all 6 `getChatMember`
  statuses incl. `restricted`'s `is_member` branch, not-ok response,
  request failure), `bot/src/i18n.spec.ts` (every key × every locale
  renders non-empty, unsupported-locale fallback), `bot/src/handlers/
  start.spec.ts` (5 cases covering the full branch set). `npm test` 67/67
  (api), `npm run test:e2e` 68/68 (api), `npm test` 9/9 (bot), typecheck
  clean on both.
- **Live-tested end to end against a real bot and a real Telegram group**
  (user-supplied BotFather token, `@My_rally_app_bot`; a throwaway group
  "Tz test" with the bot added as a member). Bootstrapped two fresh Rally
  accounts via curl against the real dev server; linked one to the user's
  real Telegram id via a direct `auth_methods` insert (a manual
  test-bootstrap step — the real account-linking UX is deliverable 6's
  Mini App, not built yet). Created an `invite_only` community pointed at
  the real group id, from a *different* organizer account than the linked
  test user, so the bridge had to do real work rather than a no-op.
  Started the real bot process (long polling) and the real backend
  (worked around the documented stale-`tsconfig.build.tsbuildinfo` build
  issue — `rm tsconfig.build.tsbuildinfo && npx tsc -p tsconfig.build.json
  && node dist/main.js`, same fix `WIRING-PROGRESS.md` already
  documented). The user sent `/start join_<communityId>` to the bot from
  their real Telegram client; confirmed via `GET /communities/:id/members`
  that the Membership row flipped to `status: 'active'`, `role: 'member'`,
  `joinedVia: 'telegram_bridge'` — correctly overriding `invite_only` — and
  the user confirmed receiving the bot's "You're verified" reply. Test
  data cleaned up afterward. All three `.env` files (`api/.env`,
  `bot/.env`, both gitignored) now hold the real bot token for the
  remainder of this phase's live testing.

## Deliverable 4 — real TelegramNotifier via BullMQ

- `api/src/notifications/real-telegram-notifier.ts`: `RealTelegramNotifier
  .send()` looks up the target user's linked Telegram `AuthMethod` (a
  no-op, not an error, if none exists — nowhere to deliver to) and
  enqueues a job on a new `telegram-notifications` BullMQ queue (reusing
  the existing Redis/BullMQ setup `DeadlinesService` already uses, not a
  second queue system), carrying `{telegramUserId, templateKey, params,
  locale}`. Swapped into `NotificationsModule`'s `TelegramNotifier`
  binding.
- **Real gap found while wiring, closed rather than left silently
  inert**: grepped every `notifications.notify(` call site in `api/src`
  (6 total) and found **none of them ever requested the `telegram`
  channel** — every call site defaults to `channels: ['in_app']` only.
  Swapping the stub for a real notifier would have changed nothing
  observable without also fixing this. Rather than editing all 6 call
  sites (scattering the same decision 6 times), centralized it in
  `NotificationsService.notify()`: a linked-and-verified Telegram account
  is now an always-on extra channel (Telegram doc §1: "the notification
  pipeline... +Telegram DM as a channel"), added automatically unless the
  caller already requested it explicitly. The stored `NotificationEvent
  .channels` reflects what was actually attempted, not just what the
  caller declared — no misleading-success gap.
- `bot/src/notification-worker.ts`: a BullMQ `Worker` draining the same
  queue, calling `bot.api.sendMessage`. Split into a pure
  `processNotificationJob()` + a thin `startNotificationWorker()` wrapper,
  same testability pattern as `handlers/start.ts`. Extended `bot/src/i18n
  .ts` with `renderNotification(templateKey, locale)` covering the 6 real
  backend templateKeys in all five locales — deliberately generic content
  (not interpolating the raw ids `params` carries, e.g. `challengeId`)
  since this deliverable makes delivery real, not a redesign of the
  notification payload shape; an unrecognized future templateKey falls
  back to a generic line rather than leaking the raw key or dropping the
  notification.
- Tests: `real-telegram-notifier.spec.ts` (2 cases), `notifications
  .service.spec.ts` (4 cases covering the auto-channel logic, including
  "doesn't duplicate telegram if already explicitly requested" and "still
  a true no-op when the category is Settings-disabled"),
  `test/telegram-notification.e2e-spec.ts` (2 cases against the real
  Redis queue — no job for an unlinked recipient, a real job with the
  right payload for a linked one, plus the stored NotificationEvent's
  `channels` field), `bot/src/notification-worker.spec.ts` (2 cases),
  `bot/src/i18n.spec.ts` extended (every templateKey × every locale
  renders, unrecognized-key fallback). 73/73 api unit, 70/70 api e2e,
  14/14 bot unit, typecheck clean everywhere.
- **Live-tested end to end against the real bot and a real linked
  Telegram account**: bootstrapped two fresh Rally accounts, linked one to
  the same real Telegram user id used in deliverable 3's test (a direct
  `auth_methods` insert, same manual test-bootstrap caveat), created a
  real ladder, issued a real challenge from the correctly-ranked entry
  (ladder reach is directional — the challenger must be reaching up, not
  down, matching `me-aggregates.e2e-spec.ts`'s established pattern) — the
  user confirmed receiving the real "You have a new ladder challenge —
  open Rally to respond" DM.
- **First attempt silently failed for an environment reason, not a code
  bug — found and fixed**: the running dev backend was a static `node
  dist/main.js` snapshot built before this deliverable's code existed, so
  the notify() call ran against the old stub with no queue at all.
  Rebuilt (`rm tsconfig.build.tsbuildinfo && npx tsc -p
  tsconfig.build.json`) and restarted before retrying — worked on the
  second attempt.
- **Real test-isolation gap found and fixed, not worked around**: running
  the e2e suite with the live bot dev process still running caused 2
  failures — the bot's real BullMQ worker was concurrently consuming the
  e2e suite's own test jobs off the same real Redis queue (correctly
  trying and failing to `sendMessage` to fake `e2e-tg-*` ids, landing
  them in `failed` rather than `waiting`/`completed`). Fixed the test's
  cleanup from `queue.drain()` (only clears waiting/delayed jobs) to
  `queue.obliterate({force: true})` in both `beforeAll`/`afterAll`, and
  documented in the test file to run this suite with the bot's dev worker
  stopped. Not a product bug — a real consequence of automated tests and
  live manual testing sharing the same real infrastructure, same category
  as this project's other documented environment quirks.

## Deliverable 5 — native bot menu

- **Backend addition (narrow, justified)**: `GET /stages/:id/leave-balance
  ?entryId=` (`api/src/competitions/challenges/challenges.service.ts`'s
  new `getLeaveBalance()`, controller route added). Only the write side
  (`POST /stages/:id/leaves`) existed before — the bot's leave toggle
  needs the real remaining-days balance and whether the entry is
  currently on leave, and computing that bot-side would mean
  re-deriving the same day-counting logic the write path already
  enforces (business-logic duplication). 3 new e2e tests
  (`api/test/leave-balance.e2e-spec.ts`).
- `bot/src/handlers/help.ts` — `/help`, static per-locale command list.
- `bot/src/handlers/needs.ts` — `/needs`: flat, cross-community list from
  real `GET /me/challenges?status=pending` (incoming only) — deliberately
  no community picker (v2.2 §13.4: a single urgent triage list).
- `bot/src/handlers/competitions.ts` — `/competitions`: community-first
  (a real inline-keyboard picker via `GET /communities/:id` names, only
  shown when the caller's competitions span more than one community —
  skipped for 0 or 1), then the real per-ladder state machine (v2.2
  §13.3): need-to-respond / waiting-on-opponent (from `GET
  /me/challenges`) → need-to-schedule / need-to-report (from the real
  `Fixture.status`/`result` already in `GET /competitions/:id`) →
  free-to-challenge (names resolved from the real `GET /stages/:id/
  challengeable`, informational only — issuing a challenge via bot
  buttons is "richer" interaction v2.2 §3 explicitly routes to the Mini
  App instead). Plus the 🏖 leave toggle (declares a real 7-day leave via
  `POST /stages/:id/leaves` when the real leave-balance allows it; shows
  "on leave until" with no button when already active — ending a leave
  early has no backend endpoint at all, a real documented gap, not
  something faked).
- `bot/src/handlers/actions.ts` + `notification-worker.ts` extended —
  structured-message keyboards (deliverable 4's Telegram DMs) now carry
  real Accept/Decline buttons for the 3 templateKeys with both a real
  actionable endpoint and the id already in `params`:
  `notif_challenge_received` (`POST /challenges/:id/respond`),
  `notif_connection_request`/`notif_training_request` (`POST
  /relationships/:id/accept|decline`). Calls the exact same endpoints the
  app's chat/Alerts already call — no parallel bot-side business logic.
  **Real gap found, not silently faked**: "schedule Accept/Propose-
  another" and "score Confirm/Dispute" keyboards have no real trigger —
  no `notify()` call site exists for `schedule_proposal`/`score_submission`
  (those are chat messages, not NotificationEvents); building them would
  mean inventing a new notification trigger outside this deliverable's
  scope. Documented for BOT-DONE.md rather than fabricated.
- `bot/src/commands.ts` — real per-chat command menus via Telegram's
  `setMyCommands` with a `{type:'chat', chat_id}` scope: labels render in
  the real `user.locale` (v2.2 §13.2's "not Telegram's client language"),
  re-synced (cheaply, cached per chat) every time a command handler
  resolves a session — "re-set on every language change" falls out for
  free rather than needing a separate trigger.
- `bot/src/action-store.ts` — Telegram's 64-byte `callback_data` limit
  can't carry two UUIDs (stageId+entryId for the leave toggle); a
  short-lived in-process correlation map avoids inventing a compact id
  encoding. Single-id callbacks (community picker, challenge/relationship
  accept-decline) encode directly, no store needed.
- **Real bug caught by a unit test, not shipped**: `InlineKeyboard()`
  starts with `inline_keyboard: [[]]` (one empty row) in grammY, so the
  `keyboard.inline_keyboard.length ? keyboard : undefined` check at both
  reply sites always treated an empty keyboard as non-empty. Fixed to
  `.some((row) => row.length > 0)`.
- Tests: 33/33 bot unit (7 suites) covering every new handler's branches
  (community picker shown/skipped, all 5 ladder states, leave
  active/available, 404/error fallbacks, all 3 structured-keyboard
  actions). 73/73 api unit, 73/73 api e2e, typecheck clean everywhere.
- **Live-tested end to end**: linked a fresh Rally account to the real
  Telegram test user, created a real 2-entry ladder, had the second
  account issue a real challenge (reaching up, matching the established
  ladder-reach test pattern). The user received the real challenge
  notification DM **with the ✅/❌ buttons**, tapped ✅, and `GET
  /me/challenges?status=accepted` confirmed the real challenge flipped to
  `accepted` — the button call genuinely round-tripped through
  `POST /challenges/:id/respond`. `/competitions` correctly showed the
  ladder (single community bucket, no picker), `/needs` and `/help` both
  confirmed working. No errors in bot logs. Test data cleaned up
  afterward.

## Deliverable 6 — Mini App

`npx expo export --platform web` succeeds cleanly (react-native-web +
react-dom were already installed from an earlier stage's browser-preview
attempt) — the export itself was never the hard part. Getting the
resulting bundle to actually **render** was: three real, independent,
compounding bugs, none of them introduced by this stage, all pre-existing
and undiscovered because no prior stage had gotten far enough into a real
web build to hit them. Found by methodically bisecting (`npx expo start
--web` for real dev-mode error overlays instead of the silent production
export, a minimal from-scratch `_layout.tsx` to rule out app code, and
directly `eval()`-ing the fetched bundle in a browser to surface a parse
error the browser's own console never reported for an externally-loaded
`<script src>`).

### Bug 1 — Metro's `resolver.platforms` never included `web`

`expo/metro-config`'s `getDefaultConfig()` returns `resolver.platforms:
['ios', 'android']` — `app.json` has no `"web"` section (never added,
since no prior stage needed one), and apparently nothing else in this
project's setup added `'web'` either. Without it, Metro's `.ios.*/
.android.*/.native.*` platform-file resolution doesn't treat "web" as its
own bucket, so `@expo/metro-runtime`'s `install.native.ts` (meant only for
ios/android) got bundled into the web build too, transitively pulling in
`react-native/Libraries/Core/InitializeCore.js` → `setUpReactDevTools.js`,
which `require()`s `ReactDevToolsSettingsManager` — a file that only
exists as `.android.js`/`.ios.js`/`.js.flow` (no generic/web variant).
Confirmed via `npx expo start --web`'s real bundler error: `Unable to
resolve "../../src/private/devsupport/rndevtools/
ReactDevToolsSettingsManager"`. Fixed in the new `metro.config.js`:
`config.resolver.platforms = [...config.resolver.platforms, 'web']`.

### Bug 2 — zustand's `exports` map resolving to its ESM build on web

With bug 1 fixed, the bundle built successfully but the page still
rendered nothing, with **zero console output at all** — not even an
explicit `console.log` placed at the very top of `RootLayout`. Confirmed
the browser's console-capture mechanism itself was fine (a trivial
sanity-check HTML page's `console.log` showed up normally); the
difference was a genuine parse-time `SyntaxError` in the externally-loaded
`<script src>`, which browsers do NOT surface to the console the way they
do runtime errors. Found by fetching the bundle and `eval()`-ing it
directly: `SyntaxError: Cannot use 'import.meta' outside a module`. Traced
to zustand's `./middleware` export: its `package.json` exports map has
`"react-native"`/`"import"`/`"default"` conditions but no `"browser"`
one; Metro's `unstable_conditionsByPlatform.web` is `['browser']`, and
rather than falling through to `"default"` (the plain CJS build, no
`import.meta`), Metro's resolution landed on `"import"` → zustand's ESM
build (`esm/middleware.mjs`), which contains a real, untransformed
`import.meta.env` check (a Vite-only dev-mode convenience Metro doesn't
support). Fixed with a targeted `resolver.resolveRequest` override in
`metro.config.js` that forces every `zustand`/`zustand/*` import to
resolve via Node's own `require.resolve()` (which correctly picks the CJS
build, confirmed directly) — sidesteps the exports-condition mismatch
entirely rather than fighting Metro's condition-resolution order, and
matches what `"react-native"`'s own condition already resolved to for
native, so iOS/Android behavior is unchanged.

### Bug 3 — `expo-secure-store` has no web implementation at all

With bugs 1–2 fixed, the bundle now executed and **console logs finally
appeared** (`Running application "main"...`), and `#root` gained a real
(but empty) wrapper `<View>` — `RootLayout` was mounting but permanently
returning `null` (`ready = fontsLoaded && hydrated` never became true).
Diagnostic logging showed `fontsLoaded: true` (the original
font-loading-hang theory from Stage 6/7.5 was **wrong** — always a build
issue, never fonts) but `hydrated: false` forever, despite zustand's own
`persist.hasHydrated()` correctly reporting `true`. Root cause:
`bootstrapSession()` (`src/store/auth.ts`) calls `getRefreshToken()`
unconditionally, which calls `expo-secure-store`'s `getItemAsync`. Its
native binding module resolves to a **literal empty object `{}`** on web
(`node_modules/expo-secure-store/src/ExpoSecureStore.web.ts` — Expo's own
deliberate placeholder, by design, not a bug in that package), so every
method call throws `TypeError: ... is not a function`, and since nothing
caught it, `bootstrapSession()`'s promise rejected before ever reaching
its `set({hydrated: true})` calls. Fixed in `src/api/client.ts`: a
`Platform.OS === 'web'` branch routes `setRefreshToken`/`getRefreshToken`/
the delete path through `window.localStorage` instead of SecureStore on
web — the standard, pragmatic trade-off most web SPAs make for this exact
situation (native keeps the real secure-storage behavior, unchanged).

### Bug 4 — `I18nManager.isRTL` is `undefined` on web, not `false`

With bugs 1–3 fixed, the app rendered its real first screen
(lang-confirm: "Rally / English / Continue in English") — but tapping
"Continue in English" did nothing. Traced with the same
console-log-after-click technique: `pick()` fired, `setLocale('en')`
resolved, but `needsReload` came back `true` for **plain English**, so the
screen went into its native-only "restart required" `Alert.alert` +
`DevSettings.reload()` path instead of calling `markSeen()` — and
`Alert.alert` doesn't do anything visible on react-native-web, so the
button appeared to do nothing. Root cause in `src/i18n/index.ts`'s
`setLocale()`: `(next.dir === 'rtl') !== I18nManager.isRTL` — react-native-
web's `I18nManager.isRTL` is `undefined`, not `false`, so `false !==
undefined` evaluates to `true` for every single locale on web. Fixed with
`I18nManager.isRTL ?? false` for the comparison, and — since web has no
"reload the native bundle" concept the way `DevSettings.reload()` does,
and react-native-web doesn't reliably apply RTL flips at runtime either —
`setLocale()` now returns `false` (no restart needed) unconditionally on
web (`Platform.OS !== 'web'` gate), rather than firing a confirmation
dialog that wouldn't accomplish anything if accepted.

### Bug 5 — Stack.Protected doesn't reliably re-resolve the focused route when a guard closes

With bugs 1–4 fixed, the Mini App genuinely rendered and the language step
advanced correctly — but every attempt to complete the auth flow (email/
mobile/Telegram, mocked or real) landed back on the `identifier` screen
("Mobile number") instead of the real destination, no matter what `status`
became. Confirmed via diagnostic `window.alert()` instrumentation on the
real device across several rounds: `initData` was genuinely present,
`loginWithTelegramWebApp` genuinely succeeded, `status` genuinely became
`'authed'` and **stayed** `'authed'` — yet the visible screen never
changed, even after an explicit `router.replace('/')` right after the
state settled.

Root-caused (not guessed) via a **headless puppeteer harness** built for
this specifically (`puppeteer` installed ad hoc for self-testing, not a
project dependency) — self-testing directly against the deployed build
instead of every hypothesis needing a live-device round trip. Confirmed
two independent, compounding causes:

1. `app/lang-confirm.tsx`'s `pick()` only called `markLanguageScreenSeen()`
   and let `Stack.Protected`'s guard flip mount whatever comes next.
   `identifier`/`otp`/`telegram-connect` (`app/_layout.tsx`) are declared
   right after the language-gate block and are **never** inside any
   `Stack.Protected` group (shared with Settings → Account → Link,
   reachable post-auth too) — when a guard closes while its own screen is
   focused, React Navigation doesn't reliably re-resolve the focused route
   against the current URL; it falls through to the first unconditional,
   never-guarded screen in declaration order instead — `identifier`, every
   time, regardless of which transition (language→auth, auth→app,
   auth→onboarding) actually fired.
2. Even with an explicit `router.replace('/')` called after the state
   settles, `"/"` itself is **statically ambiguous**: `(auth)/index`,
   `(onboarding)`, and `(tabs)/index` all map to the exact same `"/"` once
   route-group parens are stripped from the URL, and React Navigation's
   path-to-state resolution doesn't consistently pick the group that's
   *currently* active — confirmed directly: `replace('/')` → stuck on
   `identifier`; `replace('/(tabs)')` (the group-qualified path, parens
   included) → correctly lands on the real Home feed. `(onboarding)` has no
   `index.tsx` of its own (its real entry is `sports.tsx`, the first step)
   so `replace('/(onboarding)')` alone is itself an "Unmatched Route" —
   needed the concrete `/sports` instead.

Fixed with one centralized `useEffect` in `app/_layout.tsx` that computes
`activeGroup` (`'lang' | 'auth' | 'onboarding' | 'app'`) from the same
gate variables the `Stack.Protected` guards already use, and — every time
it changes, after the render committing the new guard configuration (an
effect fires after commit; calling `replace()` synchronously in the same
tick as the state change races the render and resolves against the stale
screen list) — calls `router.replace()` with the **group-qualified,
concrete** target: `/(auth)` · `/sports` · `/(tabs)`. `lang-confirm.tsx`
and every individual store action (`applySession`, `logout`,
`deleteAccount`, `completeOnboarding`, the 401 handler) that previously
had their own ad hoc `router.replace('/')` calls (added and then found
ineffective during live debugging) were reverted back to plain state
setters — this one effect is now the sole place that ever navigates in
response to an auth-state transition.

Verified with the headless harness across all four transitions on fresh
browser contexts (guest→auth, auth→onboarding, auth→app,
onboarding→app) before ever asking for another live-device round trip,
then confirmed live end-to-end via the real bot menu button on a real
phone.

### The real Mini App integration (once the above were fixed)

- `src/telegram/webapp.ts` — reads `window.Telegram.WebApp` (injected
  automatically by Telegram, no script tag to add), calls
  `.ready()`/`.expand()`, exposes the raw `initData` string. A no-op
  everywhere `window.Telegram` doesn't exist (native, a plain browser tab).
- `src/store/auth.ts`'s new `loginWithTelegramWebApp(initData)` — the
  real counterpart to the existing `mockLoginTelegram`/`mockSignupTelegram`
  (which stay exactly as documented, for native "Continue with Telegram"
  outside an actual Telegram client). Login-then-signup-fallback, same
  shape as the existing identifier→otp pattern: `POST /auth/login
  {method:'telegram', initData}`, and on a 404 ("no account linked to this
  Telegram identity") falls back to `POST /auth/signup` with the same
  `initData`. The Stage 7 backend's real HMAC verification
  (`api/src/auth/telegram-auth.service.ts`) already worked — this is the
  first real caller of it from an actual Telegram client.
- `app/_layout.tsx` — on mount, if `isTelegramWebApp()`, calls
  `initTelegramWebApp()` then `loginWithTelegramWebApp()` and holds the
  splash gate (`miniAppAuthPending`) until it resolves, so the guest auth
  screens never flash before the real auto-login attempt completes.
- `bot/src/menu-button.ts` + `bot.ts` — `setChatMenuButton` (no `chat_id`,
  so it's the default for every chat) to a `web_app` button pointing at
  `MINI_APP_URL`, called once at bot startup. Skipped (not fatal) when
  `MINI_APP_URL` isn't configured.
- `bot/README.md` — the exact local-dev tunnel commands (a static export +
  `npx serve` + a tunnel), since Telegram requires HTTPS to load a Mini
  App even in dev. **Real gap found while writing this**: `localtunnel`
  shows a first-visit "friendly reminder" interstitial page to real
  browser traffic (confirmed live — the user hit it on the very first
  test) that a Mini App user can't meaningfully click through inside
  Telegram's webview. Switched to Cloudflare's free "quick tunnel"
  (`cloudflared tunnel --url`, no account/signup needed) instead, which
  has no such interstitial — documented as the recommended option, with
  `localtunnel` no longer mentioned. (Also found: this sandbox's network
  blocks QUIC/UDP, causing `cloudflared`'s default protocol to fail
  outright — `--protocol http2` is required here specifically; noted as a
  sandbox quirk, not something every dev environment needs.)

### Pick-opponent / coach-contact / entries pickers (deliverable 1's search endpoint, wired here)

- **`src/components/ui.tsx`'s new `UserSearchPicker`** — a shared,
  debounced (300ms, 2-char minimum) search box + result list backed by
  `GET /users/search` (`src/store/social.ts`'s new `searchUsers()`),
  reusable across every picker that needed one.
- **`app/challenge/pick-opponent.tsx`** — replaced the mock `OPPONENTS`
  FlatList outright with `UserSearchPicker`. Real gap found and fixed in
  the same pass: `app/match/report-score.tsx` resolved the picked
  opponent via `findOpponent()`, which ONLY checks the mock `OPPONENTS`
  array — a real picked user id would have resolved to `undefined` and
  silently rendered nothing. Exported `resolveContact()` from
  `src/store/chat.ts` (previously module-private) and switched
  report-score.tsx to it — the same real `GET /users/:id/profile`
  fallback `fetchConversations` already uses elsewhere.
- **`app/competition/new.tsx`** — entries step now uses
  `UserSearchPicker` instead of a raw-user-id-paste `TextField`; picked
  entries carry a real `name` (passed through to `POST /competitions`,
  which already accepted an optional per-entry `name` — confirmed against
  `CreateCompetitionDto`) instead of showing a bare id in the review list.
- **`app/coach/[id].tsx` — NOT restructured, a real gap documented rather
  than faked**: this screen's entire rich detail view (bio,
  `sportsCoached`, `experienceYears`, `languages`, `venues`,
  `certificationOnFile`) has no real backend field to source from at
  all — Coach doc §2's own scope explicitly marks these `CoachProfile`
  columns "Reserved... never rendered in v1", and no
  coach-detail/directory endpoint was ever built (BACKEND-DONE.md
  confirms this). Deliverable 1's `role=coach` search filter exists
  specifically for this picker, but there's no tractable way to make
  *this* screen real without a new backend endpoint outside deliverable
  1's stated minimal scope — restructuring it would mean inventing a
  coach-profile-detail API this phase never asked for. Left exactly as
  Stage 7.5 documented it (mock `COACHES` array, real `POST
  /relationships/coaching`/`openOrCreateDm` calls that 404 against it) —
  flagging this plainly for BOT-DONE.md rather than silently building a
  parallel “real” coach flow that doesn't match what the rich screen
  displays.

### Verification

- `npm run typecheck` clean throughout (checked after every one of the
  five bug fixes and every picker change), `tsconfig.json` gained `bot/**`
  and `dist/**` exclusions (same class of fix `WIRING-PROGRESS.md` already
  made for `api/**` — the root typecheck was sweeping up `bot/`'s own
  `@types/jest` globals once `bot/` existed).
- `api`: 73/73 unit + 73/73 e2e passing (one e2e test flakes when the real
  bot worker is running concurrently against the same Redis queue and
  races the test's own job off the `waiting`/`completed` lists —
  confirmed by stopping the bot and re-running in isolation: passes
  clean; not a regression, same class of issue documented in deliverable
  4). `bot`: 33/33 unit passing.
- **Live-tested end to end** against the real bot and a real Telegram
  client on a real phone, tunneling both the web build and the backend
  (two separate Cloudflare quick tunnels — the Mini App bundle bakes in
  `EXPO_PUBLIC_API_URL` at build time, so it must point at a URL the phone
  can actually reach, not `localhost`; both needed at least one
  mid-session restart when their quick-tunnel connections went stale after
  several hours). Confirmed via the real "🎾 Open Rally" menu button:
  the app renders, the language step advances, and — after fixing bug 5
  above — a fresh Telegram identity's `initData` completes the full
  `initData` → real JWT → authenticated session round-trip and lands
  directly on the real Home feed, no manual steps or reload needed.

## Deliverable 7 — BOT-DONE.md + final verification

`BOT-DONE.md` written — what shipped across all 6 deliverables, every real
gap found and left honest (coach detail screen, schedule/score notification
buttons, ending a leave early, manual test-bootstrap account-linking for
deliverables 3–5), and what's explicitly out of scope for this phase (card
rasterization, charter PDF, Admin Panel). `CLAUDE.md`'s build-state table
row for Stage 8 updated to reflect Phase A's actual completion instead of
"Designed — not built".

## Post-Phase-A regression: "shows fake/placeholder data, practically nothing works"

Reported after Phase A shipped. Investigated as its own pass before
starting Phase B, per CLAUDE.md's rule that a severe reported regression
blocks new feature work until root-caused.

**First hypothesis (wrong, but worth recording so it isn't re-litigated):**
deliverable 6's `app/_layout.tsx` guard-transition effect (Bug 5 above) is
the only unconditional, non-`Platform.OS`-gated change to shared
navigation code in the whole stage — a plausible "leaked web fix broke
native" candidate. Tried a version that skipped firing the redirect on the
component's first render (to stop it from clobbering whatever screen a
cold start/relaunch would otherwise land on), reasoning that a fresh mount
only ever has one `Stack.Protected` group's screens in the tree so "/"
shouldn't be ambiguous the way Bug 5 describes. **Empirically wrong**:
tested live (real signup → onboarding → Home, then a real full page
reload while authenticated) and the modified version reproduced Bug 5's
exact original symptom — stuck on the "Mobile number" screen after
reload. The unconditional replace-on-every-`ready`-render turns out to be
necessary even on a cold mount, not just on live transitions; reverted to
the original Stage 8 code (`git checkout -- app/_layout.tsx`), confirmed
the revert lands correctly on Home after a real reload. This file ships
unchanged from deliverable 6.

**Actual root cause, confirmed live**: the repo-root `.env` (gitignored,
never committed — `.env.example` was correct throughout and never
changed) had `EXPO_PUBLIC_API_URL` still pointed at the Cloudflare quick
tunnel URL used for deliverable 6's Mini App testing
(`https://cheaper-civil-insert-download.trycloudflare.com`), left over
from that session and never reverted to `http://localhost:3000`. Every
`apiFetch` call — native and web both, same inlined env var — was
silently failing against a dead host. Confirmed the exact mechanism live:
with the stale URL, submitting the signup email screen never even
produced an outbound network request (no error surfaced either — the
`fetch` to a resolved-but-dead host just hangs); with `.env` corrected to
`http://localhost:3000` and the API brought up locally (`docker compose
up -d` for Postgres/Redis, `rm tsconfig.build.tsbuildinfo` for the
known-stale-incremental-cache issue BACKEND-PROGRESS.md already
documents, then `npm run start:dev`), a full live pass worked end to end:
signup → OTP (dev code) → profile → terms → onboarding (sports/city/
photo/bio) → real Home render → Competitions tab's real (empty, correctly
so for a fresh test account) Needs-you/History state → a real page reload
while authenticated landing back on Home, not stuck.

This explains the reported symptom precisely: Home feed and Partner
Finder are intentionally still Stage-2 mock (APP-BACKEND-WIRED.md) and
need no network call, so they kept rendering fine; every real,
backend-wired screen (Competitions, Alerts, chat, social graph, coach
flows) depends on `apiFetch` and would silently stall or error against
the dead tunnel — "shows fake data, nothing else works" is exactly what
that looks like from the outside.

**Not a code regression** — nothing in the committed diff caused this,
and there is nothing to commit for the fix itself (`.env` is gitignored).
Native and web share the exact same `EXPO_PUBLIC_API_URL`, so this
explains — and this fix resolves — both identically; a live native
device/emulator walkthrough wasn't possible in this environment (no
`adb`/emulator present), but the mechanism is platform-independent by
construction (one inlined env var, read identically by both), so the web
walkthrough above stands in for both per CLAUDE.md's "if you can't test
it, say so" rule.

**Worth a cheap follow-up, not done here** (scope creep beyond a
regression fix): nothing today warns a dev when `EXPO_PUBLIC_API_URL`
looks like a temporary tunnel host rather than `localhost`/a LAN IP — a
one-line dev-only console warning on boot would have caught this in
seconds instead of shipping a full "everything's broken" report.
