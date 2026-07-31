# Rally — Roadmap

Companion to [`PRODUCTION-READINESS-REPORT.md`](PRODUCTION-READINESS-REPORT.md). Three phases:

- **Phase A — Critical before launch.** Security holes, missing infra, and gaps that would make the app unsafe or unusable for real users. Executed one task at a time; each task updates this file, `CLAUDE.md`, and `CHANGELOG.md` on completion.
- **Phase B — Must-have for V1.** Real product gaps (mock data standing in for real features, enforcement gaps in already-built rules, test coverage) that don't block a first launch to a small/trusted audience but block a genuine public V1.
- **Phase C — Nice to have.** Polish, scale-later concerns, and deferred scope (Admin Panel).

Sizes: **S** = hours, **M** = 1–3 days, **L** = a week+.

Status legend: ⬜ not started · 🔶 in progress · ✅ done.

---

## Phase A — Critical before launch

| # | Task | Priority | Effort | Dependencies | Files involved | Status |
|---|---|---|---|---|---|---|
| A1 | Fix competition authorization IDOR: add visibility/ownership checks to `GET /competitions/:id`, `POST /competitions/stages/:stageId/end-ladder-cycle`, `.../advance-to-knockout` | Critical | S | None | `api/src/competitions/competitions.controller.ts`, `api/src/competitions/competitions.service.ts`, `api/src/competitions/progression.service.ts` | ✅ |
| A2 | Add global rate limiting (`@nestjs/throttler`), stricter limits on auth/OTP/password-reset endpoints; remove/replace the single in-memory login throttle | Critical | M | None | `api/src/app.module.ts`, `api/src/auth/auth.controller.ts`, `api/src/auth/auth.service.ts`, `api/package.json` | ⬜ |
| A3 | ~~Bind the real Telegram notifier as the default DI provider~~ — **already done**, correcting this report's own initial claim | Critical | — | — | `api/src/notifications/notifications.module.ts` | ✅ (no-op — verified already correct) |
| A4 | Add `notif_*` i18n entries (5 locales) and wire Alerts + Messages unread badge to `GET /me/notifications` instead of direct Challenge reads / hardcoded `true` | Critical | M | None | `src/i18n/index.ts`, `src/components/alerts.tsx`, `src/components/ui.tsx` (`TopBar`), `app/(tabs)/index.tsx`, `src/store/*` (new notifications store) | ⬜ |
| A5 | Add `GET /health` endpoint (liveness + DB/Redis readiness) | Critical | S | None | `api/src/app.controller.ts` or new `api/src/health/` module | ⬜ |
| A6 | Add CI pipeline: typecheck+build+test gates for mobile/api/bot on push/PR | Critical | M | None | `.github/workflows/ci.yml` (new) | ⬜ |
| A7 | Add Dockerfiles for `api/` and `bot/`, extend `docker-compose.yml` so the full stack is containerizable | Critical | M | A5 (health check used by container healthcheck) | `api/Dockerfile` (new), `bot/Dockerfile` (new), `docker-compose.yml` | ⬜ |
| A8 | Add baseline accessibility props (`accessibilityLabel`/`accessibilityRole`) to core interactive primitives | Critical | M | None | `src/components/ui.tsx`, `app/(tabs)/_layout.tsx`, key form components | ⬜ |
| A9 | Paginate `GET /conversations/:id/messages` (cursor-based, matching Activity's existing pattern) | High | S | None | `api/src/chat/messages.service.ts`, `api/src/chat/messages.controller.ts`, `src/store/chat.ts`, `app/chat/[id].tsx` | ⬜ |
| A10 | Constant-time compare for `BOT_SERVICE_TOKEN` | Medium | S | None | `api/src/auth/bot-service-token.guard.ts` | ⬜ |
| A11 | Crash reporting (Sentry) scaffolding for mobile + backend + bot | Critical | M | **User must choose/provide a Sentry DSN (or alternative) before this can be completed for real** | `app/_layout.tsx`, `api/src/main.ts`, `bot/src/index.ts`, all three `package.json` | ⬜ (blocked on user input) |
| A12 | Real OTP delivery (SMS/email) + real push notifications (APNs/FCM) | Critical | L | **User must choose vendors (e.g. Twilio/SNS for SMS, SendGrid/SES for email, FCM/APNs credentials) before this can be completed for real** | `api/src/auth/otp.service.ts`, `api/src/notifications/push-notifier.ts`, new provider client modules | ⬜ (blocked on user input) |

---

## Phase B — Must-have for V1

| # | Task | Priority | Effort | Dependencies | Files involved |
|---|---|---|---|---|---|
| B1 | Enforce `challengePolicy` ("connections only") in challenge creation | High | S | None | `api/src/competitions/challenges/challenges.service.ts` |
| B2 | Enforce `walkoverPolicy` in bracket/pool engines; extend `resultReportingWindowHours` deadline scheduling beyond ladder-only | High | M | None | `api/src/competitions/progression.service.ts`, `api/src/competitions/deadlines/` |
| B3 | Enforce decline-penalty (`maxDeclinesBeforePenalty`) — `declineCountThisCycle()` exists but is never called | Medium | S | None | `api/src/competitions/challenges/challenges.service.ts` |
| B4 | Implement Swiss Buchholz tiebreaker (currently `return 0`) | Medium | S | None | `api/src/competitions/standings.service.ts` |
| B5 | Fix Custom format progression: `advancePoolToKnockout` should populate the existing `stages[1]` placeholder + its `customComposition` rule instead of creating a parallel bracket stage | Medium | M | None | `api/src/competitions/progression.service.ts`, `api/src/competitions/competitions.service.ts` (`createCustom`) |
| B6 | Add a data-fetching/caching layer (React Query or equivalent) and migrate `chat.ts`/`competitions.ts`/`social.ts`/`community.ts` off hand-rolled caching | High | L | None | `src/store/*.ts`, `src/api/client.ts`, `package.json` |
| B7 | Wire other users' avatars (`GET /users/:id/profile` and friends should carry `avatarUrl`) | Medium | S | None | `api/src/users/users.service.ts`, relevant DTOs, `src/components/profile.tsx`, feed/chat avatar render sites |
| B8 | Replace mock data with real endpoints: chat opponent search/picker, coach detail, Explore proximity/level filters, onboarding city lookup | High | L | New endpoints needed per item (user-directory search, geo lookup) | `src/store/chat.ts`, `app/challenge/pick-opponent.tsx`, `app/match/report-score.tsx`, `app/coach/[id].tsx`, `src/components/explore.tsx`, `app/(onboarding)/city.tsx` |
| B9 | Build the 5 remaining Activity types (Scheduled/Event/Poll/Announcement/News) or retire their now-dead feed card components | Medium | L | Product decision on which types are actually wanted | `api/src/activity/`, `src/components/feed.tsx` |
| B10 | Mobile test suite: install a test runner (Jest + React Native Testing Library), add coverage for core flows (auth, feed, chat, competition creation) | Critical | L | None | root `package.json`, new `**/*.test.tsx` files |
| B11 | Split god-files: `feed.tsx` (1127 lines), `seeding.service.ts` (1012), `progression.service.ts` (979), `ui.tsx` (854), `competition-forms.tsx` (788), `explore.tsx` (727) | Medium | L | Best done incrementally alongside other Phase B work touching these files | listed files |
| B12 | Real-time chat/notifications (websocket or SSE) instead of poll/refetch-only | High | L | B6 (caching layer should land first so realtime pushes have somewhere sane to write) | `api/src/chat/`, new gateway module, `src/store/chat.ts` |
| B13 | Fix remaining DB smells: index `Message.senderId`/`Result.reportedByUserId`/`confirmedByUserId`; resolve or formally document the `externalMatchId` dead columns; remove the unused `JWT_REFRESH_SECRET` env var or start using it | Low | S | None | `api/prisma/schema.prisma`, new migration, `api/src/config/env.validation.ts` |
| B14 | Structured logging (replace `console.log`/`console.error` with a real logger, e.g. `pino` or Nest's built-in `Logger` consistently) | Medium | M | None | `api/src/`, `bot/src/` |

---

## Phase C — Nice to have

| # | Task | Priority | Effort | Dependencies | Files involved |
|---|---|---|---|---|---|
| C1 | Admin Web Panel v1 (per Telegram doc §9) | Medium | L | Phase B's format-creation/detail-viewer work must stay stable underneath it | new `admin/` app or web module |
| C2 | Bot webhook mode (currently long-polling only) | Low | S | Real hosting target with a stable public URL | `bot/src/bot.ts`, `bot/src/index.ts` |
| C3 | Analytics integration | Low | M | Product decision on vendor | mobile app root, `api/src/` |
| C4 | Feature flags system | Low | M | None | new module, mobile + backend |
| C5 | CDN for uploaded media (replace local-disk static serving) | Medium | M | Cloud storage decision (S3/Arvan/etc — `media/multer.config.ts`'s header already anticipates this swap) | `api/src/media/multer.config.ts`, `api/src/media/media.controller.ts` |
| C6 | Backup/restore runbook + automation for Postgres/Redis | Medium | M | Hosting target decided | ops docs, `docker-compose.yml` or hosting-specific tooling |
| C7 | Animation/motion polish (Reanimated or similar) | Low | M | None | `src/components/*` |
| C8 | BullMQ retry/backoff + dead-letter handling for all three bot-facing queues | Medium | S | None | `api/src/notifications/`, `bot/src/*-worker.ts` |
| C9 | Bot Dockerfile + process-manager config beyond A7's baseline (health checks, auto-restart policy tuning) | Low | S | A7 | `bot/Dockerfile`, `docker-compose.yml` |

---

## Execution log

Phase A tasks are implemented one at a time. Each completed task gets a row here with its commit/date; see `CHANGELOG.md` for user-facing detail.

| Date | Task | What happened |
|---|---|---|
| 2026-07-29 | A1 | Fixed. `GET /competitions/:id` now runs behind `OptionalJwtAuthGuard` + a new `CompetitionsService.assertViewable` gate (private-community competitions require the organizer or an active member; public/standalone unaffected). `end-ladder-cycle`/`advance-to-knockout` now require the caller to be the competition's organizer, via a new shared `ProgressionService.assertIsOrganizer` (refactored out of the pre-existing `closeBoxLeagueCycle` check, which was already doing this correctly). Build clean, 18/18 unit suites (125 tests) pass unchanged. |
| 2026-07-29 | A3 | **Verified already fixed, not touched.** This report's own initial claim ("real Telegram notifier exists but isn't bound as default") was wrong — checked `notifications.module.ts` directly: `TelegramNotifier` is already bound to `RealTelegramNotifier`, and `communities.module.ts`'s `TelegramVerifier` is already bound to `RealTelegramVerifier`. Only `PushNotifier` (mobile APNs/FCM push) is still `StubPushNotifier` — that's the genuinely infra-blocked part, tracked under A11/A12. Corrected in `PRODUCTION-READINESS-REPORT.md`. |
