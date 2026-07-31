# Rally — Production Readiness Report

Generated: 2026-07-29. Scope: full-repo audit (mobile app, backend API, Telegram bot, database, tests, docs) performed by direct code inspection and four parallel research passes, cross-referenced against `CLAUDE.md` and `VERIFICATION-REPORT.md` rather than trusting either. Where a prior doc's claim was re-verified, that's noted; where this pass found something none of the existing docs surfaced, it's flagged as **new**.

This report does not re-litigate what `VERIFICATION-REPORT.md` already established stage-by-stage (that document remains the authoritative history of Stages 6–8.9). It answers a different question: **is this deployable to real users today, and if not, what stands in the way.**

---

# 1. Current Completion

Estimates are for "production-grade," not "demo-grade" — a feature that works in a live-verified happy path but lacks tests, error handling, or enforcement of its own documented rules is scored down.

| Area | % | Basis |
|---|---|---|
| **Mobile App** | **70%** | 49 screens, typecheck clean, RTL/i18n/design-token discipline genuinely excellent. Dragged down by: zero automated tests, 5 of 8 feed card types still mock, several screens (opponent picker, coach detail, Explore proximity/level filters, city input) backed by mock arrays, zero accessibility props anywhere, no push notifications, unbounded chat message list. |
| **Backend API** | **75%** | Core Competition Engine (all 9 format families) is real and e2e-tested. Dragged down by: a real IDOR (unauthenticated competition read, unauthenticated progression-advance endpoints), no rate limiting beyond one in-memory login throttle, unpaginated chat endpoint, several documented-but-unenforced rule fields (`walkoverPolicy`, `challengePolicy`, decline-penalty), Swiss Buchholz stub, OTP never actually delivered. |
| **Database** | **85%** | ~35 models, 12 clean incremental migrations, FK indexing mostly consistent, JSON-config-over-migration design is a deliberate, sound tradeoff. Minor smells: a few unindexed FK columns, two dead/reserved polymorphic columns pointing at a model that doesn't exist yet. |
| **Authentication** | **80%** | Email/mobile signup+login+link genuinely wired with real bcrypt + rotating, hashed, revocable refresh tokens. Telegram is real but Mini-App-only by deliberate design (correct, not a gap). Real gap: OTP codes are logged server-side only, never sent via SMS/email — any flow depending on OTP delivery is non-functional for a real user today. |
</br>| **Activity Feed** | **55%** | The write path and the new `GET /activities` read path are real (Stage 8.6) and now carry likes/comments (uncommitted `engagement` feature, itself complete and tested). But only 4 of 8 original card types are Activity-backed; Scheduled/Event/Poll/Announcement/News have no producing Activity type and remain Stage-2 mock. |
| **Chat** | **65%** | Structured messages (schedule/score/training-request) are genuinely persisted end-to-end, no free-text by design. Real gaps: message list has no pagination (`messages.service.ts` unbounded `findMany`), no real-time delivery (no websocket anywhere — polling/refetch only), opponent search is a hardcoded mock array. |
| **Ladders** | **90%** | The most mature subsystem — correct defaults, cascade updates, bye placement, cooldowns all tested. Gaps: `challengePolicy` (connections-only) persists but is never read by `challenges.service.ts`; decline-penalty is computed but never invoked. |
| **Tournament Engine** | **75%** | All 9 format families create and play through real engine code as of Stage 8.7–8.9, including bracket-variant topology and Box League rollover. Gaps: Swiss's Buchholz tiebreaker is a literal no-op, `walkoverPolicy` unenforced anywhere, Custom format's post-first-stage progression doesn't populate its own placeholder stage (documented, unfixed). |
| **Notifications** | **35%** | Backend pipeline (`NotificationEvent`, `ActivityService.create`) is real and singular; Telegram delivery is genuinely wired (`RealTelegramNotifier`). But: `notif_*` template keys (`notif_challenge_received`, `notif_comment_new`, etc.) have zero i18n entries in any locale; mobile push is still `StubPushNotifier`; Alerts reads Challenge data directly rather than this pipeline; Messages unread badge is a hardcoded `true`. This has been "unaddressed" across every stage from 8.6 through 8.9 per `CLAUDE.md`'s own row notes. |
| **Telegram Bot** | **80%** | Mini App button, notification push, `/competitions`+`/needs` lookups, membership bridge, card rasterization, and charter PDF posting are all real, tested, with genuine Telegram initData HMAC verification. Gaps: zero retry/backoff on any of the 3 BullMQ queues (permanent silent failure on transient errors), long-polling only (no webhook mode), no Dockerfile/process manager. |
| **Admin Panel** | **0%** | Scoped only, zero code. Correctly deferred — see Roadmap. |
| **Tests** | **40%** | Backend: 18 unit spec files + 16 e2e spec files, real and passing per the last verified run. Bot: 9 spec files. **Mobile: zero automated tests of any kind** — no test runner even installed. Weighted across the whole system, this pulls the number down hard. |
| **CI/CD** | **0%** | No `.github/workflows` or any other CI config anywhere in the repo. Every "green build" claim in every `*-DONE.md` doc to date was a manually-run local command, not a gated pipeline. |
| **Deployment** | **10%** | `docker-compose.yml` exists but only defines local dev Postgres+Redis — no Dockerfile for the API, bot, or mobile web build; no deploy scripts, no hosting config, no health-check endpoint, no CDN, no backup/restore process. `env.validation.ts` is solid (fails fast on missing secrets), which is the one real production-readiness asset here. |

---

# 2. Missing Features

### Critical (blocks a real launch, not just polish)

- **No CI/CD pipeline at all.** Every quality gate this project claims to enforce (typecheck, build, tests, the `sport ===` grep guard) is manually run and only as reliable as whoever remembered to run it that session.
- **No deployment artifacts.** No Dockerfile for `api/` or `bot/`, no hosting/orchestration config of any kind. The app cannot be deployed anywhere today without someone building this from scratch.
- **Authorization hole (IDOR):** `GET /competitions/:id` (`api/src/competitions/competitions.controller.ts:24-27`) has no visibility/membership check — any caller, including unauthenticated ones, can read any competition regardless of its parent community's privacy. `POST /competitions/stages/:stageId/end-ladder-cycle` and `.../advance-to-knockout` require only `JwtAuthGuard` with **no ownership check** — any logged-in user can advance/end any organizer's competition. Contrast with `closeBoxLeagueCycle` in the same service, which does check ownership correctly — this is an inconsistency, not a fundamental design gap, and is cheap to fix.
- **OTP codes are never actually sent.** `api/src/auth/otp.service.ts` logs the code server-side only. Any flow depending on OTP delivery is non-functional outside a dev environment with console access.
- **No rate limiting at the framework level.** The only throttle is a single in-memory per-process login counter — meaningless the moment there's more than one API instance, and absent entirely on password reset, OTP verification, comment/like, and every other endpoint.
- **Push notifications are fully stubbed** (`StubPushNotifier`, requires real APNs/FCM credentials to fix — see Phase A12). Telegram delivery, by contrast, is already correctly wired to `RealTelegramNotifier`/`RealTelegramVerifier` in `notifications.module.ts`/`communities.module.ts` — an earlier pass of this report claimed otherwise based on a stale docs note; corrected after checking the module bindings directly.
- **Zero crash reporting / error monitoring** (no Sentry or equivalent) anywhere in mobile, backend, or bot.
- **Mobile app has zero automated tests** — no test runner is even installed in the root `package.json`.

### High

- **Notification pipeline has no consumers.** Alerts reads Challenge data directly instead of `GET /me/notifications`; the Messages unread badge is a hardcoded `true`; `notif_*` template keys have no i18n translations in any of the 5 locales. This has been called out, unaddressed, since Stage 8.6.
- **Chat message list is unpaginated** (`messages.service.ts` — plain `findMany`, no cursor/limit) — will degrade linearly with conversation length.
- **No real-time delivery anywhere** — no websocket/SSE in the stack; chat and notifications are refetch-on-mount only.
- **`walkoverPolicy`, `challengePolicy`, and decline-penalty are all documented, schema-backed, and unenforced.** A user can set "connections only" and still receive challenges from anyone; a no-show never triggers the configured walkover behavior outside ladder's own hand-rolled path.
- **Swiss Buchholz tiebreaker is a literal `return 0` stub.**
- **BullMQ has zero retry/backoff configuration across all three bot-facing queues** (notifications, card posts, charter posts) — a transient Telegram 429 or network blip permanently fails that job with no requeue, no dead-letter queue.
- **Zero accessibility props anywhere in the codebase** (`accessibilityLabel`/`accessibilityRole`/`accessible` — confirmed repo-wide, not a sampling gap). This is a genuine App Store/Play Store review risk, not just an ethical one.
- **No data-fetching/caching layer** — no React Query/SWR; every zustand store (`chat.ts`, `competitions.ts`, `social.ts`, `community.ts`) hand-rolls what a caching library would give for free, duplicated four times with no shared abstraction.
- **God-files needing decomposition**: `src/components/feed.tsx` (1127 lines, mixes card rendering + chat preview + comments + pagination), `api/src/competitions/seeding.service.ts` (1012 lines), `api/src/competitions/progression.service.ts` (979 lines) — both mixing pure algorithmic logic with Prisma I/O in a way the newer `engine/backdraw.ts`/`engine/box-rollover.ts` pattern already shows how to avoid.
- **Other users' avatars aren't wired** — `GET /users/:id/profile` and friends don't carry `avatarUrl`; every avatar but the signed-in user's own renders initials-only.

### Medium

- 5 of 8 original feed card types (Scheduled/Event/Poll/Announcement/News) have no backend Activity type or creation trigger — dead UI code, not wired to anything real.
- Explore's proximity ("Coaches near you") and skill-level filters, the chat opponent picker (`pick-opponent.tsx`, `report-score.tsx`), the coach detail screen (`app/coach/[id].tsx`), and onboarding's city input are all still backed by hardcoded mock arrays with no real endpoint behind them.
- `app/account.tsx`'s org/coach desk shortcuts are local-only mock state, no persisted role/session.
- `app/settings/help.tsx` is a stub FAQ/contact list.
- Minor DB smells: `Message.senderId` and `Result.reportedByUserId`/`confirmedByUserId` are unindexed FK columns; `Comment.externalMatchId`/`Like.externalMatchId` reference a model (`ExternalMatch`) that doesn't exist yet.
- `BOT_SERVICE_TOKEN` comparison (`bot-service-token.guard.ts`) uses `!==` instead of a constant-time compare — a minor timing side-channel on an internal secret.
- N+1 patterns: `account-deletion.service.ts`'s daily sweep loop, `challenges.service.ts`'s per-fixture update loops where a batched `updateMany` would do.
- `JWT_REFRESH_SECRET` is validated at startup but never actually referenced anywhere in application code (refresh tokens are opaque random strings, not JWTs) — dead, confusing config.
- Access tokens are stateless JWTs with no server-side revocation before natural 15-minute expiry — logout doesn't invalidate an already-issued access token.

### Low

- Admin Web Panel (Stage 9) — correctly unscoped for now, but will eventually need building before the org/community-management story is complete.
- Bot webhook mode not implemented (long-polling is fine at current scale; documented as "a one-line production change, not built").
- No feature-flag system, no analytics, no CDN (media served from local disk via Express static — fine for a dev/staging box, wrong the moment there's more than one API instance or real traffic), no documented backup/restore process for Postgres/Redis beyond the docker-compose volumes existing.
- No animation library anywhere in the app (no Reanimated/Moti/Lottie) — pure functional UI, no motion polish.

---

# 3. Technical Debt

- **Duplicated logic**: mock opponent-resolution is copy-pasted across `src/store/chat.ts`, `app/challenge/pick-opponent.tsx`, and `app/match/report-score.tsx` instead of one shared mock/fixture module (soon to be deleted anyway once a real endpoint exists, but worth doing once rather than fixing three places).
- **Bad architecture / missing abstraction**: no server-state caching layer — the four largest zustand stores are, in effect, a hand-rolled, non-shared reimplementation of what React Query provides. This is the single highest-leverage frontend refactor available (see Roadmap).
- **God-services / god-components**: `seeding.service.ts` (1012 lines), `progression.service.ts` (979 lines), `src/components/feed.tsx` (1127), `src/components/ui.tsx` (854), `src/components/competition-forms.tsx` (788), `src/components/explore.tsx` (727). All mix multiple concerns (pure logic + I/O on the backend; rendering + data-fetching + pagination on the frontend) that the codebase's own later work (`engine/backdraw.ts`, `engine/box-rollover.ts`) already demonstrates how to separate cleanly.
- **Inconsistent naming**: `score_submission` vs. the architecture doc's `score_report` — a known, intentionally-kept drift, low risk but worth a one-time rename before it spreads further.
- **Poor separation of concerns**: Prisma calls and business/algorithmic logic are interleaved throughout `competitions/` services rather than isolated into pure, independently-testable functions — the exception (`engine/backdraw.ts`, `engine/box-rollover.ts`) is the better pattern and should become the norm, not the exception.
- **Scalability issues**: the in-memory login throttle and BullMQ's un-configured retry policy both silently stop working correctly the moment there's more than one API process — this is the kind of bug that only surfaces under real production load, after launch, when it's expensive to diagnose.
- **Database design problems**: two dead/reserved polymorphic columns (`externalMatchId` on `Comment`/`Like`) pointing at a model that doesn't exist; a handful of unindexed FK columns on tables that will grow linearly with usage (`Message`, `Result`).
- **API design issues**: authorization enforcement is inconsistent across otherwise-similar endpoints (`closeBoxLeagueCycle` checks ownership; `end-ladder-cycle`/`advance-to-knockout` don't) — this is the kind of pattern that invites the next endpoint to copy the wrong example.

---

# 4. Security Audit

| Area | Verdict | Detail |
|---|---|---|
| Authentication | ✅ Solid | bcrypt for passwords/OTP hashes; real Telegram initData HMAC verification (`telegram-auth.service.ts`) with `timingSafeEqual` and a staleness window — genuinely implemented, not trusted blindly. |
| Authorization | ❌ **Real gap** | Unauthenticated/unauthorized read on `GET /competitions/:id`; two progression-mutation endpoints (`end-ladder-cycle`, `advance-to-knockout`) missing ownership checks present elsewhere in the same file. `challengePolicy` (a user-facing privacy promise) is silently unenforced. |
| Rate limiting | ❌ Missing | No `@nestjs/throttler` or equivalent anywhere; only a single-process in-memory login counter, not viable beyond one instance, and absent on every other endpoint (OTP verify, password reset, comments/likes). |
| Validation | ✅ Solid | Every one of 29 DTOs uses `class-validator`; zero `@Body() body: any` escape hatches found. |
| SQL injection | ✅ Clean | Zero `$queryRaw`/`$executeRaw` usage anywhere — 100% parameterized Prisma queries. |
| XSS | 🔍 Likely fine, not independently verified | React Native's `Text` rendering auto-escapes by default and no `dangerouslySetInnerHTML`-equivalent was found in any agent's pass, but UGC (comments, chat, competition/community names) rendered through `react-native-web` on the web build specifically wasn't given a dedicated XSS pass — worth a targeted check before launch given the new comments feature. |
| CSRF | ✅ Low risk | Auth is bearer-JWT via `Authorization` header, not cookies — no cookie-based session was found anywhere, which is the main CSRF vector. |
| JWT | 🔍 Mixed | Signing secrets are required and validated at startup with no hardcoded fallback (good). Access tokens are stateless with no revocation before natural 15-minute expiry — logging out doesn't invalidate a still-live access token, an accepted tradeoff at this TTL but worth stating explicitly. |
| Refresh tokens | ✅ Solid | Opaque random strings, SHA-256 hashed at rest, real rotation on refresh, real revoke/revoke-all. This is better than the JWT-access-token half of the story. |
| Permissions | 🔍 Mixed | See Authorization above — the pattern exists and is correctly applied in most places (comments/likes ownership, Box League cycle-close) but not universally. |
| Admin security | N/A | No admin surface exists yet to secure. |
| Secrets | ✅ Clean | `env.validation.ts` fails fast on missing `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET`/etc.; `.env.example` files contain only placeholder `"change-me"` values; no secret was found hardcoded in source. `BOT_SERVICE_TOKEN` comparison isn't constant-time (minor). |
| Environment variables | ✅ Clean | Validated via `class-validator` at boot; `PUBLIC_API_URL` has a documented, sensible fallback. |

**Bottom line**: the cryptographic/auth fundamentals (password hashing, refresh-token design, Telegram HMAC) are genuinely well-built — better than the authorization layer sitting on top of them. The IDOR and missing rate-limiting are the two items that would concern a security reviewer most, and both are cheap, targeted fixes (see Phase A).

---

# 5. Performance Audit

- **Unnecessary renders**: not deeply profiled in this pass (would need a running app + React DevTools profiler) — flagged as an open item, not a confirmed problem.
- **React Query / cache strategy**: absent entirely. All server state is manual `apiFetch` + zustand, with no stale-time, no request dedup, no background refetch — a real architectural gap, not a style choice (see Technical Debt).
- **Pagination**: real and cursor-based on the Activity feed (`onEndReached`/`before`/`limit`). Missing on chat messages (`messages.service.ts`, unbounded `findMany`) and the Alerts list (`ScrollView` + `.map()`, low risk today but the same anti-pattern).
- **Infinite scrolling**: implemented only in `feed.tsx`; chat renders full history via `ScrollView` with no windowing at all.
- **Database indexes**: mostly good — FK columns are indexed throughout `Fixture`, `Challenge`, `Entry`, etc. Two real gaps: `Message.senderId`, `Result.reportedByUserId`/`confirmedByUserId`.
- **N+1 queries**: found in `account-deletion.service.ts`'s daily anonymization sweep and `challenges.service.ts`'s per-item update loops (both cases, a batched `updateMany` would replace a per-row loop).
- **Websocket efficiency**: N/A — there are no websockets anywhere in the stack. This is itself worth flagging: chat and notifications are entirely poll/refetch-based, which is a UX gap as much as a performance one (see UX Audit).
- **Memory usage**: the bot's shared single Puppeteer `Browser` instance (not one per job) is a sound design, with per-job page cleanup in `finally` blocks and explicit render timeouts — no leak pattern found there. Mobile app memory wasn't profiled.

---

# 6. UX Audit

Rally's stated vision is "Strava + Facebook + LinkedIn + tournament engine," global, RTL-first. Measured against that:

- **Onboarding**: genuinely built and live-verified end-to-end (sports→city→photo→bio→done), with the `main_onboarding` tour auto-triggering correctly on first Home arrival. A real strength.
- **Navigation**: 49 screens with an actual regression guard (`scripts/check-routes.js`) wired into `typecheck` — this is a better-than-average safety net for a project this size, and it demonstrably caught a real bug once already (`/login-password`).
- **Empty states**: partially confirmed handled (e.g., the Custom-format knockout stage's "no fixtures yet" state, live-verified) but not audited screen-by-screen in this pass.
- **Loading states**: generally routed through i18n correctly (the one hardcoded `'…'` was fixed at Stage 8.7); no loading-skeleton pattern was observed anywhere, just text/spinner states.
- **Animations**: none — no Reanimated/Moti/Lottie anywhere in the dependency tree. Purely functional, no motion polish, which is a legitimate "later" item, not a defect.
- **Accessibility**: a genuine, total gap — zero `accessibilityLabel`/`accessibilityRole`/`accessible` usage anywhere in the codebase. For a global, multi-locale, RTL-first product this is a real risk (both ethically and as an App Store/Play Store review criterion), and it's the one UX finding in this report that belongs in Phase A rather than later polish.
- **Consistency**: a genuine strength — zero hardcoded hex colors, zero `marginLeft`/`marginRight`/literal `left/right` RTL violations, and i18n key coverage confirmed present across all 5 locales in every sample checked. The design-token and i18n discipline this project has maintained since Stage 1 is real and holds up under a repo-wide grep, not just spot checks.

---

# 7. Production Readiness

| Item | Status |
|---|---|
| Push Notifications | ❌ Stubbed (`StubPushNotifier`), no APNs/FCM config anywhere |
| Analytics | ❌ None |
| Monitoring | ❌ None |
| Crash Reporting | ❌ None (no Sentry or equivalent) |
| Logging | 🔶 `console.log`/`console.error` only — no structured logging, no aggregation, no log levels |
| Feature Flags | ❌ None |
| Backup | 🔶 Postgres/Redis data persists in docker-compose named volumes locally; no documented backup process, no offsite/scheduled backup |
| Restore | ❌ No restore process defined or tested |
| CDN | ❌ Media served from local disk via Express static — no S3/CDN, won't survive multi-instance deployment |
| Caching | ❌ No app-level cache (Redis exists but is BullMQ-only) |
| Redis | ✅ Present, used correctly for BullMQ job queues |
| Sentry | ❌ Not integrated anywhere (mobile, backend, or bot) |
| Health Checks | ❌ No `/health` endpoint found anywhere in `api/src` |
| Admin Dashboard | ❌ Not built (Stage 9, correctly scoped-only) |
| CI/CD | ❌ No `.github/workflows`, no pipeline of any kind |
| Containerization | ❌ No Dockerfile for `api/`, `bot/`, or the mobile web build — only dev-dependency containers (Postgres, Redis) exist |
| Rate limiting | ❌ See Security Audit |
| Secrets management | ✅ Validated at boot, no hardcoded fallbacks, `.env.example` clean |

---

# 8. ROADMAP.md

See [`ROADMAP.md`](ROADMAP.md) (written as a separate file per the requested deliverable) for the phased plan with priority, effort, dependencies, and files-involved per task.

---

# 9. Execution

Per instructions, only **Phase A** of the roadmap will be implemented now, one task at a time, each followed by updates to `ROADMAP.md`, `CLAUDE.md`, and `CHANGELOG.md`, and each gated on a clean build + passing tests + clean lint before being marked done.
