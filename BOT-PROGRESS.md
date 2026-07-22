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

Not started.

## Deliverable 6 — Mini App

Not started.

## Deliverable 7 — BOT-DONE.md + final verification

Not started.
