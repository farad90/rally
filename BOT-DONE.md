# BOT-DONE.md — Stage 8 (Telegram Bot/Mini App), all phases complete

Originally written at the end of Phase A only; refreshed during the
Stage 8.6 wiring pass because CLAUDE.md's build-state table already
correctly listed Phase B (card rasterization), Phase C (web hardening),
and the charter PDF as done, but this doc still called them
"out of scope for this phase" — a reader of this file alone would have
wrongly believed those were still unbuilt. All of Phase A's original
content below is unchanged and still accurate; Phase B/C + the charter
PDF are folded in as shipped item 7. `BOT-PROGRESS.md` has the full
deliverable-by-deliverable detail, including every bug found and its root
cause in context — this file is the summary: what shipped, what's real
vs. stubbed/deferred, and every gap found honestly along the way.

## What shipped

1. **Backend prerequisites** — `GET /users/search?q=&role=` (name
   substring + role filter, capped at 20) and `GET
   /venues/:venueId/availability?date=` (reads real `Fixture` rows; no
   `Venue` entity exists in the schema, so this is the documented
   "or equivalent"). Both wired into the app immediately, not deferred:
   `challenge/schedule.tsx`'s conflict check and three pickers
   (pick-opponent, competition entries, coach search) all use real data
   now instead of mock arrays.
2. **`bot/` service** — grammY (locked), TypeScript, long-polling for
   local dev (webhook is a one-line production change, not built).
   `POST /auth/telegram/bot-session` bridges a Telegram user id to a real
   Rally JWT, gated by a shared-secret header, reusing the existing
   `SessionService` — no parallel auth logic.
3. **Real `TelegramVerifier`** — the membership bridge (`getChatMember`)
   is genuinely live, not stubbed. Verified end to end against a real
   Telegram group: `/start join_<communityId>` flips a real Membership to
   `active`, correctly overriding `invite_only`.
4. **Real `TelegramNotifier`** — enqueues onto a real BullMQ queue, a real
   worker drains it via `sendMessage`. A linked Telegram account is now an
   always-on extra notification channel across every `notify()` call site
   (was previously silently `in_app`-only everywhere — a real gap closed,
   not just a stub swapped in).
5. **Native bot menu** — `/start`, `/help`, `/needs` (flat cross-community
   triage), `/competitions` (community-first, real per-ladder state
   machine: waiting/need-respond/need-schedule/need-report/free-to-
   challenge, plus a leave toggle), and real Accept/Decline buttons on
   challenge/connection/training-request notification DMs. All read/write
   through the exact same endpoints the app already uses — no bot-side
   business-logic duplication anywhere.
6. **The Mini App, for real** — `window.Telegram.WebApp` detection, the
   SDK script tag, `loginWithTelegramWebApp` (real HMAC-verified
   `initData` → login-then-signup-fallback, the first real caller of
   Stage 7's Telegram auth), and the bot's persistent "🎾 Open Rally" menu
   button pointing at the tunneled web build. Getting this to actually
   render and authenticate correctly surfaced **five independent,
   pre-existing bugs** (Metro's missing `web` platform, zustand resolving
   to an untransformed ESM build, `expo-secure-store` having no web
   implementation at all, `I18nManager.isRTL` being `undefined` on web,
   and — the significant one — `Stack.Protected` not reliably
   re-resolving the focused screen when a guard closes, permanently
   stranding every session on the `identifier` screen regardless of auth
   state). All five root-caused and fixed; see `BOT-PROGRESS.md`
   deliverable 6 for the full story of each, including the headless
   puppeteer self-test harness built to root-cause the last one without
   needing a live-device round trip per hypothesis.

7. **Card rasterization + Telegram group posting (Phase B), charter PDF
   (v2.3 §3)** — `app/card-render/[activityId].tsx` (a headless,
   unauthenticated route feeding real Activity data into the exact same
   card component the Home feed uses) is Puppeteer-screenshotted by
   `bot/`'s `card-post-worker.ts` and posted as image + caption into the
   Activity's community group, gated by the same
   `isEligibleForTelegramFanout()` check `BACKEND-DONE.md` already
   documented as "real and tested even with nothing consuming it yet" —
   this is that consumer. `charter-post-worker.ts` does the same for the
   `charterPublished` Activity type, rendering
   `app/charter-render/[competitionId].tsx` to a PDF (Puppeteer's
   `page.pdf()`) and posting it as a pinned document in the community's
   group, in `groupLanguage`. `puppeteer.launch()` itself lives in
   `card-post-worker-runtime.ts`/`charter-post-worker-runtime.ts`, split
   out from the queue-processing logic above them so the worker files
   (and their tests) never load the real `puppeteer` package — same ESM/
   CJS reasoning as deliverable 6's split, just applied a second time.

**Verification** (re-run 2026-07-27, Stage 8.6 pass): 89/89 backend unit
tests (14 suites) + 76/76 backend e2e tests (13 suites) against a live
Postgres, 40/40 bot unit tests (9 suites), `npm run typecheck`/build
clean throughout — re-verify these counts before trusting them, they
grow every stage. Every deliverable was also live-tested against real
infrastructure at the time it shipped, not just automated tests: a real
BotFather-issued token, a real Telegram group, a real linked Telegram
account, and — for deliverable 6 — a real phone opening the Mini App
through the bot's own menu button and completing a real signup/login.

## Real gaps found and left honest, not faked

- **`app/coach/[id].tsx` was not restructured.** Its rich detail fields
  (bio, `sportsCoached`, `experienceYears`, `languages`, `venues`,
  `certificationOnFile`) have no backing schema columns at all — Coach
  doc §2 explicitly marks these "Reserved... never rendered in v1", and
  no coach-detail/directory endpoint exists (`BACKEND-DONE.md` confirms
  this). Making this screen real would mean inventing a new backend API
  outside every deliverable's stated scope. Left exactly as Stage 7.5's
  mock data, flagged here rather than silently patched over.
- **Schedule/score notification keyboards have no real trigger.** Deliverable
  5 wired Accept/Decline buttons for the three notification types that
  have both a real endpoint and the right id in `params`
  (challenge/connection/training-request). `schedule_proposal` and
  `score_submission` are chat messages, not `NotificationEvent`s — there's
  no `notify()` call site for them to hang a button on. Building one would
  mean inventing a new notification trigger this phase never asked for.
- **Ending a ladder leave early has no backend endpoint.** The bot's leave
  toggle can declare a leave (real `POST /stages/:id/leaves`, real balance
  check) but can only show "on leave until X" once active — there's no
  write path to cancel one early. Documented, not faked with a bot-local
  workaround.
- **Every live test's account-linking step was a manual test-bootstrap
  shortcut** (a direct `auth_methods` DB insert), not the real Mini App
  account-link UX — because that UX didn't exist until deliverable 6 was
  built. Deliverable 6 itself was verified with the real flow (a fresh
  Telegram identity signing up for the first time through the actual Mini
  App), so this gap only affected deliverables 3–5's test setup, not
  what's being shipped.
- **Local dev tunnels (Cloudflare quick tunnels) are not stable
  infra** — their URLs change on every restart and the connection itself
  can go stale after a few hours even without restarting. Fine for this
  phase's dev-loop verification; explicitly not something to solve here,
  same as `bot/README.md` already notes for ngrok.

## Explicitly out of scope for Stage 8 entirely

- Admin Web Panel v1 — Stage 9, scoped only (Telegram doc §9), not
  started. Per `VERIFICATION-REPORT.md`'s remediation plan, not
  recommended to start until the organizer creation UI it would
  administer exposes rule fields for more than 4 of the ~9 format
  families (Stage 8.7 territory).

## Stack/conventions notes for whoever picks this up next

- `bot/` is a sibling of `api/`, its own `package.json`/`tsconfig.json`/
  jest config — never shares business logic with `api/`, only calls its
  HTTP endpoints (including the `bot-session` bridge for acting-as-user
  calls).
- `bot/src/i18n.ts` is a **separate, standalone** locale table from
  `src/i18n/index.ts` (the bot is its own Node process and can't import
  Expo/React Native code) — covers only the strings the bot itself needs
  (notification templates, command replies), all five locales, same
  zero-hardcoded-strings rule as the app.
- The Mini App is the real app's web export, not a rebuilt bot-side UI —
  `metro.config.js` (root) and `app/+html.tsx` are the two files that make
  the web build possible at all; neither existed before this phase.
