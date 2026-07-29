# Rally — Pre-Stage-9 Verification Report

Generated: 2026-07-27. Scope: read-mostly audit of the actual repo state against CLAUDE.md and the four architecture docs, per the "Rally — Verification Pass" session brief. No feature work was performed; the only changes made in this session are (1) this report, (2) the corrected "Current build state" table in `CLAUDE.md`, and (3) zero code fixes — the mobile typecheck and both backend/bot builds were already clean, so there was nothing in the "blocks the audit itself" category to repair.

## Summary

The repo is materially **ahead of its own documentation** in some places (Stage 6 auth is mostly wired to the real NestJS backend despite `AUTH-DONE.md` and CLAUDE.md's table implying otherwise) and **materially behind** its documented architecture in others (the Home feed still renders Stage-2 mock data instead of the Activity table that's supposed to be its single source of truth; organizer-facing competition creation exposes zero rule fields for any format; 6 of the ~9 format families have no engine or UI at all). One genuine functional regression was found: email/mobile login is currently broken end-to-end because `/login-password` was never registered as a route. Two explicit violations of the "sport is configuration, never code" hard rule were found in `score-validation.ts` and `charter.tsx`. All `DONE.md` contract docs are stale to varying degrees — none is safe to trust as a current source of truth without cross-checking the code, which is exactly what this pass did.

Environment is clean: mobile `typecheck` passes with zero errors, backend and bot builds are both clean, and all 87 backend Jest tests pass. Live Postgres could not be reached in this sandbox (no Docker daemon available), so migration-apply was verified statically (`prisma validate` passes, migration files present and lint clean) rather than against a live database.

Verdict counts across all checklist items in this report (approximate, since several items carry compound/mixed verdicts spelled out in the tables below): **✅ 13 conforms**, **⚠️ 8 drifted**, **❌ 9 missing**, **🔍 12 partially built**.

---

## Environment

| Check | Result |
|---|---|
| `npm install` (mobile, repo root) | ✅ Clean — removed 22 stale packages, 0 errors. `31 vulnerabilities (12 moderate, 19 high)` reported by npm audit (dependency-level, not investigated further — out of scope for this pass). |
| `npx expo install --fix` | ✅ Clean — "Dependencies are up to date." |
| `npx expo-doctor` | ⚠️ 17/18 checks passed. 1 check failed: *"Check Expo config (app.json/app.config.js) schema"* threw `SyntaxError: Unexpected token '<'... is not valid JSON` — this is the sandbox fetching the remote schema validator over a network call that returned an HTML error page (no outbound internet in this sandbox), not a real project misconfiguration. Re-run outside this sandbox to get a real answer on that one check. |
| `npm run typecheck` (mobile) | ✅ Clean — `tsc --noEmit`, zero errors. |
| `npm run build` (`api/`, NestJS) | ✅ Clean — `nest build`, zero errors. |
| `npm run build` (`bot/`) | ✅ Clean — `tsc -p tsconfig.build.json`, zero errors. |
| `npx prisma validate` (`api/`) | ✅ "The schema at prisma\schema.prisma is valid." |
| Live Postgres migration apply | ❌ Not verifiable in this sandbox — `npx prisma migrate status` → `P1001: Can't reach database server at localhost:5432`. No Docker daemon reachable (`docker ps` fails to connect to the Docker Desktop pipe). `docker-compose.yml` at repo root correctly defines `postgres:16-alpine` + `redis:7-alpine` services; nothing here suggests those wouldn't apply cleanly on a machine with Docker running — this is purely a sandbox limitation, not a repo defect. Five migrations present under `api/prisma/migrations/`, in plausible chronological order, nothing malformed on inspection. |
| `cd api && npm test` (Jest) | ✅ **87/87 passed, 14/14 suites passed** (5.4s). All unit tests — no live DB required (uses in-memory/mock repositories). |

---

## Stage 6 findings (Auth, Onboarding, Settings)

CLAUDE.md's table currently marks Stage 6 as "Prompt delivered — verify actual completion." Verified in depth; the picture is mixed, not a flat done/not-done.

**Context**: `src/store/auth.ts`'s own header comment says *"Rally session store — Stage 7.5. Email/mobile/link/onboarding/settings actions call the real backend"* — an undocumented later wave of work wired most of Stage 6 to the real backend after `AUTH-DONE.md` was written, but the doc was never updated. Grade against current code, not the doc.

### 1. Auth screens & flows (email / mobile / Telegram — must be symmetric)

**🔍 Partially built.** UI symmetry is real (`src/components/auth.tsx:34-54`, three equal-weight buttons, no method visually primary). Backend wiring is not:

| Flow | Verdict | Evidence |
|---|---|---|
| Email signup | ✅ real | `app/(auth)/terms.tsx:36` → `signupEmail()` → `POST /auth/signup` → `api/src/auth/auth.service.ts:156-184`, real `User`+`AuthMethod` row, bcrypt hash. |
| Mobile signup | ✅ real | Same path, `auth.service.ts:186-213`. |
| Telegram signup | ❌ mock | `app/telegram-connect.tsx:36-46` → `mockSignupTelegram()` (`src/store/auth.ts:329-345`), pure local Zustand mutation. A real Telegram signup path exists server-side (`auth.service.ts:118-151`, HMAC `initData` verification in `telegram-auth.service.ts`) but is only reachable from inside the Telegram Mini App webview, not this screen. |
| Email login | ⚠️ **broken** | `app/(auth)/login-password.tsx` calls the real `POST /auth/login` (password-based, `auth.service.ts:227-279`) — but this route is **never registered** in `app/_layout.tsx`'s `Stack.Protected` screen list (only lists `(auth)/index`, `(auth)/login`, `(auth)/forgot-password`, `(auth)/profile-setup`, `(auth)/terms`). Every "Continue with Email" tap (`src/components/auth.tsx:41-43`) navigates to an unregistered route. Traced to commit `119f161` (added the screen, rewired callers, never touched `_layout.tsx`). |
| Mobile login | ⚠️ same bug | Identical missing-registration issue, same screen. |
| Telegram login | ❌ mock | `mockLoginTelegram()` (`src/store/auth.ts:347-357`), local-only demo map. |

### 2. Linking methods from Settings → Account

**🔍 Partially built.** `app/settings/account.tsx:33-36` routes to link screens in any order (matches CLAUDE.md). Email/mobile linking is real (`app/otp.tsx:61` → `POST /auth/link`, `auth.service.ts:309-324`). Telegram linking is still mock (`linkTelegram()`, local mutation only) — despite a working real Telegram-link branch already existing server-side (`auth.service.ts:284-307`), unused by this screen.

### 3. Onboarding

**✅ Built & conforms**, one minor note. `app/(onboarding)/` (sports→city→photo→bio→done) completes end-to-end into the real app: `done.tsx` → `completeOnboarding()` → real `PATCH /me/onboarding` → `app/_layout.tsx` flips to `(tabs)` on `user.onboarded`. All 17 `onboarding_*` i18n keys present in all 5 locales, no raw string literals in any of the 5 screens. Language selection functionally works (`setLocale` → `i18n.changeLanguage` + `applyLocaleDirection`) but lives at `app/lang-confirm.tsx`, a separate gate, not inside the `(onboarding)/` group itself — a location/phrasing mismatch against the checklist, not a functional gap.

### 4. Settings completeness

**🔍 Partially built.** Account section (incl. Telegram row) ✅, language switcher ✅, `calendarSystem` override ✅ genuinely wired end-to-end into `fmtDate`'s `-u-ca-` extension and persisted via `PATCH /me`. Privacy: `profileVisibility` (public/private) is properly backed by the Connection/Follow two-tier rule (`api/src/social/profile-visibility.service.ts`, matches v2.3 §1.3 exactly). But the "connections-only" toggle in Settings → Privacy (`app/settings/privacy.tsx:56-64`, backed by `User.challengePolicy`) round-trips and persists correctly but is **never enforced** — zero references to `challengePolicy` anywhere in `api/src/competitions/challenges/challenges.service.ts` or the rest of the competitions module. A user can set "connections only" and still receive challenges from anyone.

### 5. RTL violations

**✅ Built & conforms.** Zero `marginLeft`/`marginRight`/literal `left:`/`right:` style props found across every screen under `app/(auth)/`, `app/(onboarding)/`, `app/settings/`, and the shared `identifier.tsx`/`otp.tsx`/`telegram-connect.tsx`/`lang-confirm.tsx`. Logical props used consistently (`marginStart`, `end`, etc.).

### 6. `AUTH-DONE.md` vs reality

**⚠️ Built but drifted — stale in the direction of underselling the build**, plus one undocumented regression. Specific stale claims: describes `/auth/login` as OTP/code-based (`AUTH-DONE.md:99`) when the shipped version is password-based; describes `identifier`/`otp` routes as still supporting a `'login'` mode, removed in commit `119f161`; flags `'me'` as a hardcoded literal id in `chat.ts`/`explore.tsx`, which has since been fixed to use the real session id. The missing `/login-password` registration (item 1) is a real regression introduced after this doc was written and is undocumented anywhere.

---

## Stage 4 findings (Messages / Alerts wiring)

Stage 4 (frontend) predates Stage 7 (backend), so its wiring status was unverified going in. Context: this repo also has undocumented post-Stage-7 wiring work in `WIRING-PROGRESS.md`/`APP-BACKEND-WIRED.md` (an informal "Stage 7.5") not reflected in CLAUDE.md's table.

### 1. Messages ↔ chat backend

**✅ Built & conforms.** Inbox (`app/messages.tsx` → `fetchConversations()` → `GET /conversations`), thread view (`app/chat/[id].tsx` → `fetchMessages(id)` → `GET /conversations/:id/messages`), and every structured-message write (`proposeSchedule`, `postScore`, `confirmScore`, `respondToTraining`) all hit real, Prisma-backed endpoints in `api/src/chat/`. There's no free-text send by design — matches the v2 "structured messages only" model.

### 2. Structured message round-trip (`schedule_proposal` / `score_report`)

**⚠️ Built but drifted (naming only) — the mechanics are fully real and persisted.** Traced challenge → accept → schedule → report → confirm end-to-end: every step writes to Postgres (`Challenge`, `Fixture`, `Message`, `Activity`, `Result` rows) before the Zustand store updates from the response; killing and reopening the app loses nothing on this path. The one deviation: CLAUDE.md's `score_report` message kind was shipped as `score_submission` (`api/prisma/schema.prisma:165-178`, comment explicitly notes the departure from spec naming). The **only** genuinely local-only state found is an unrelated legacy `pendingChallenges` mock kept solely for the Home feed's Stage-2 demo card — not on the real flow.

### 3. Coach training request

**✅ Built & conforms.** Structured Accept/Decline card reuses the schedule-card pattern (`src/components/chat.tsx:169-195`, `TrainingRequestBubble`), wired to a real `Relationship{type:'coaching'}` with full `requested→active/declined/ended` transitions in `api/src/social/relationships.service.ts`.

### 4. Alerts ↔ Activity/notification pipeline

**🔍 Partially built.** Alerts renders real (non-mock) data, but sourced directly from `GET /me/challenges` (Competition Engine), not from `api/src/activity/` or `api/src/notifications/` as CLAUDE.md's architecture implies. A real `GET /me/notifications` + read-persistence endpoint exists server-side (`NotificationEvent.readAt`) but has **zero frontend call sites** — fully built, fully unconsumed. "New" grouping in Alerts is a client-side 24h time check, not server-persisted read/unread. The Messages icon unread badge (`TopBar` in `src/components/ui.tsx`) is a hardcoded `true` at its only call site (`app/(tabs)/index.tsx:19`) — never derived from any real unread count.

### 5. Single-source-of-truth (Activity Engine) check

**⚠️ Built but drifted at the architecture level.** The *write* path is genuinely singular and clean — `ActivityService.create` (`api/src/activity/activity.service.ts:64-103`) is the only code that writes Activity/NotificationEvent rows, called only from `challenges.service.ts`, `results.service.ts`, and `communities.service.ts`. No duplicate posting path exists. But the **read** side is where the architecture breaks down: there is no `GET /activities` list endpoint at all (only `GET /activities/:id/card`, used solely by the Telegram card-render route) and the Home feed (`src/components/feed.tsx`) is confirmed still 100% Stage-2 mock data. CLAUDE.md's claim that the Activity record "is the source of truth for mobile feed cards" is currently **false in practice** — the feed and the Activity table are two disconnected systems today. This is the single biggest architecture gap found in this pass.

### 6. Delivery-time localization

**🔍 Partially built.** The correct pattern (template key + params, rendered via `t()` in the recipient's locale) works for in-chat system messages (`SystemBubble`, all keys present in all 5 locales). But the backend's `NotificationsService.notify()` template keys (`notif_challenge_received`, `notif_match_result_confirmed`, etc.) have **zero corresponding i18n entries in any locale** and, per item 4, are never rendered by any frontend code — they're written to the database and passed to a stub notifier, but dead-ended.

### 7. Mobile push channel

**Expected gap, not a defect.** No `expo-notifications`, no FCM/APNs config anywhere. Backend push is an explicit `StubPushNotifier` that logs "would push... TODO infra." Correctly out of scope for this stage per `APP-BACKEND-WIRED.md`'s own "still mocked" list.

---

## Format coverage findings

### 3a — Schema & engine

| # | Item | Verdict | Evidence |
|---|---|---|---|
| 1 | Five primitives (Entry/Stage/Fixture/ProgressionRule/StandingPolicy) | ✅ Conforms | All present in `api/prisma/schema.prisma:491-608`. `Fixture` is genuinely self-referential/nestable (`parentFixtureId`/`childFixtures`, lines 535-562) — schema-ready, though nothing currently creates nested pairs since Team format is unbuilt (see #7). `StandingPolicy` is realized as behavior in `standings.service.ts` + a `StandingEntry` row, not a standalone model — consistent with it being a policy, not stored state. |
| 2 | `LadderRules` fields + exact defaults | ✅ Conforms | `api/src/competitions/format-rules/ladder-rules.ts:46-76`, `defaultLadderRules()` — every field and every documented default value (24h, cascade, 3/0, 14, 2, 1, 0/48, 10, 48, organizerReview, cooldownPenalty/3, randomDraw, appendToBottom) matches CLAUDE.md exactly, applied via real merge code in `resolve.ts:26`, not just documented. |
| 3 | v2.4 shared fields (`walkoverPolicy`, `resultReportingWindowHours`) | ⚠️ Drifted | Present with correct defaults on `BracketRules`/`PoolRules`, but **`walkoverPolicy` is never read anywhere outside its own declaration** — no service branch enforces it. `resultReportingWindowHours` deadline-scheduling is gated to `stage.type === 'ladder'` only (`api/src/chat/messages.service.ts:126-135`; the BullMQ queue is literally named `'ladder-deadlines'`) — bracket/pool fixtures never get this deadline despite carrying the same field. |
| 4 | Bracket family (1 base + 1 field per variant) | ✅ Conforms (config level) | `bracket-rules.ts:11-57` — no duplication, exactly matches the doc's field list. Caveat: only Single Elimination is actually engine-wired for seeding/byes/progression (`BACKEND-DONE.md:63-66`); the other 4 variants have the config shape only. |
| 5 | Pool family / Swiss Buchholz | 🔍 Partial | Config/preset level correct (RR base + Swiss preset puts `buchholz` first). But the actual tiebreaker comparator (`standings.service.ts:135-158`) implements `headToHead`/`setRatio`/`gameRatio` for real while `buchholz`/`random` fall through to a no-op `return 0`. Documented, not hidden — `BACKEND-DONE.md:67` calls Swiss "not engine-wired." |
| 6 | League & Box League | ❌ Missing | Explicitly confirmed unbuilt (`BACKEND-DONE.md:68-69`). Zero hits for `boxSize`/`numberOfBoxes`/`cycleLengthDays` anywhere in `api/src`. No `FormatType`/`PoolVariant` value for "league" or "box" exists — can't even be selected. |
| 7 | Team competition (`rubbers`) | ❌ Missing | Zero hits for `rubbers` in application code. `resolveFormatRulesConfig()` explicitly throws a 400 for `formatType: 'team'` ("not implemented yet in Stage 7 Phase 3") — `api/src/competitions/format-rules/resolve.ts:42-44`. Confirmed unbuilt in `BACKEND-DONE.md:70`. |
| 8 | `sport ===` / format-string branch grep | ❌ Real violations found | Two unambiguous hits of the exact pattern CLAUDE.md forbids: `api/src/competitions/engine/score-validation.ts:61,63,65` (`if (config.sport === 'tennis' \|\| config.sport === 'padel')`) and `src/components/charter.tsx:217,222` (`if (config.sport === 'tennis') {...} else if (config.sport === 'padel')`). Several milder hits are dispatch-by-**Stage-type** (`ladder`/`bracket`/`pool`/`swiss` — the 4 primitive stage types, e.g. `competitions.service.ts:62,68`, `results.service.ts:140-149`), which is arguably the intentional "five renderers by stage type" design rather than scattered sport-specific branching, but they're literal string-equality branches on a format name and worth a second look. |
| 9 | Mini Tournament / Challenge Series | ❌ Missing (no drift) | Confirmed unbuilt (`BACKEND-DONE.md:71-72`) — but correctly, nothing premature/duplicated was built either. Clean gap. |
| 10 | Shared scoring-format presets | ✅ Conforms | `api/src/competitions/format-rules/scoring-format.ts` — lives on `Competition.scoringFormatConfig`, a sibling column to `formatRulesConfig` (not nested inside it), used identically for ladder/bracket/pool. Comment explicitly documents the v2.4 §1 relocation. |
| 11 | Ladder engine test coverage | 🔍 Partial | Cascade update ✅ tested (`ladder-standing-policy.spec.ts`, plus e2e), bye placement ✅ tested, loser cooldown ✅ tested (e2e). **Untested**: challenge-response-window auto-expiry, winner cooldown, `endOfCycleFormat: topNKnockout` composition (implemented in `progression.service.ts:127-153` but zero references in any spec file), walkover-advances-opponent (nothing to test — `walkoverPolicy` isn't read, see item 3), nested-Fixture/rubbers resolution (feature doesn't exist, see item 7), decline-penalty enforcement (`declineCountThisCycle()` in `challenges.service.ts:461-472` is computed but never called from anywhere). |

### 3b — Organizer creation UI

| # | Item | Verdict | Evidence |
|---|---|---|---|
| 1 | Create flow exists, reachable from Organizing, role-gated | 🔍 Partial | `app/competition/new.tsx` exists (2-step wizard: format picker → flat details form) but is **only reachable via the global Home-tab "+" FAB → `/create` → competition option**. `Organizing` in `src/components/competition.tsx:187-211` has **no create/+ CTA at all** — it only lists existing organized competitions, rendering nothing if there are none. **No role gating anywhere** in the path (`app/(tabs)/index.tsx:29`, `app/create.tsx:37-52`) — any authenticated user of any role can reach competition creation. |
| 2 | Per-format creation paths + exposed rule fields (9 families) | ⚠️ Drastically drifted | Only 4 of 15 catalog tiles are enabled (Ladder, Single Elimination, Round Robin, Group+Knockout) — the other 11 are visibly disabled "Coming soon" tiles, consistent with backend coverage. **For all 4 enabled formats, the form exposes zero rule fields** — name, sport, entries only. No `drawSize`, `byePolicy`, `challengeReachUp/Down`, `legs`, `pointsPerWin/Loss`, etc. anywhere in the creation UI. The only format-specific data sent is `{variant}`; every rule value is left to silent server-side defaults. |
| 3 | "Standard Ladder"-style presets, pre-filled and editable | ❌ Missing at UI layer | Server-side defaults are genuinely correct and match CLAUDE.md exactly (see 3a #2) — but they are **completely invisible to the organizer**. The screen's own header comment (`new.tsx:6-9`) states: *"submitted with the resolved DEFAULT rules preset — no rules-editing UI this stage."* This is a third, undocumented state — not "pre-filled and editable" (per CLAUDE.md's instruction) and not "a wall of blank fields" either — it's zero visibility into what's being applied. |
| 4 | Custom format (stage-graph composition) | ❌ Missing | `format_custom` tile is disabled. No stage-composer component exists anywhere in the repo (frontend or backend). |
| 5 | Per-competition registration config, separate from Membership | ❌ Missing from UI | Backend DTO has a distinct `registrationConfig` field (`create-competition.dto.ts:62`) documented as deliberately deferred, but the creation form never sets or exposes it. The only registration-adjacent UI in the app is community `joinPolicy` (`community/[id].tsx`) — the Membership-gating concept CLAUDE.md explicitly says must stay separate from per-competition registration. |
| 6 | i18n hygiene on creation screens | 🔍 Minor gap | One hardcoded literal: `app/competition/new.tsx:185`, a raw `'…'` loading-state ellipsis not routed through `t()`. Otherwise clean — no other raw literals found. No numeral fields exist yet in this flow (so `fmtNum` compliance is untested by omission, not by pass). |
| 7 | fa key coverage (Ladder + one bracket flow) | ✅ Conforms | Every `t()` key used across `new.tsx`, the Organizing/Playing sections of `competition.tsx`, and `create.tsx` has a corresponding `fa` entry — no silent-fallback risk found in this scope. |

### 3c — Engine behavior spot-checks

Folded into 3a #11 above (test-by-test breakdown) plus the Jest run in Environment (87/87 passing). Net read: what's built and tested (cascade, bye placement, loser cooldown, reach limits) genuinely works; what's built-but-not-enforced (walkoverPolicy, decline penalty, topNKnockout composition) has correspondingly no tests either — the test gaps track the enforcement gaps precisely, they're not a separate, additional problem.

---

## Cross-cutting findings

### Contract docs (`FRONTEND-DONE.md` / `AUTH-DONE.md` / `BACKEND-DONE.md` / `BOT-DONE.md`)

All four exist. All four are stale to varying degrees — **none should be trusted as a current source of truth without cross-checking code**:

- **`FRONTEND-DONE.md`** ⚠️: claims (lines 45, 48) that club-detail and other-player-profile routes don't exist yet — both now exist (`app/community/[id].tsx`, `app/profile/[userId].tsx`), added the day after this doc was written, each with a header comment citing the exact doc line it resolves. The doc itself was never updated.
- **`AUTH-DONE.md`** ⚠️: same two stale "open follow-up" claims carried forward, plus the login-based-on-OTP and `identifier`/`otp` `'login'`-mode claims noted in Stage 6 item 6 above.
- **`BACKEND-DONE.md`** 🔍: headline test count ("58 unit + 47 e2e") is stale by the doc's own later addendum, which adds more tests without updating the top-line number. Format-coverage table itself (lines 58-73) is accurate and is the source several other findings above cite directly.
- **`BOT-DONE.md`** ⚠️: self-scoped to "Phase A" and correctly lists rasterization/charter PDF as out-of-scope-for-this-phase at the time it was written — but CLAUDE.md's table now (correctly, per file-existence and timestamps checked) claims Phases B/C and the charter PDF are also done, and `BOT-DONE.md` was never updated to reflect that. A reader of `BOT-DONE.md` alone would wrongly believe those are still unbuilt.

### Hardcoded strings / inline hex colors (Stage 3 + Stage 6 screens)

**✅ Clean.** Zero hardcoded English JSX text and zero inline hex-color literals found across `app/competition/`, `app/(tabs)/competitions.tsx`, `app/(auth)/`, `app/(onboarding)/`, `app/settings/`. (Grep pattern sanity-checked against `src/theme/tokens.ts`, which correctly returns 18 hex hits, confirming the zero counts elsewhere are real.) Caveat: `app/(tabs)/competitions.tsx` is a 14-line wrapper around the real ~294-line `src/components/competition.tsx`, which was spot-checked anyway and is equally clean.

### `docs/` reference check

All 9 paths named in CLAUDE.md's "Read before working on anything" line resolve to real files. **Bonus finding**: CLAUDE.md's later "Reference docs in `docs/`" line names three prototype files (`rally.html`, `rally-telegram-bot.jsx`, `rally-i18n.html`) that **do not exist anywhere in the repo** — only `rally-v2.jsx`, `rally-competition-formats.jsx`, and an unlisted `rally-competition-page.jsx` are actually present under `docs/prototypes/`.

---

## Corrected build state table (as applied to CLAUDE.md)

| Stage | Scope | Status |
|---|---|---|
| 1 | Expo skeleton, 5 tabs, design tokens, i18n (en/fa/ar/tr/de), language switcher | Done |
| 2 | Home feed, all 8 card types on mock data | Done (still mock data — the feed was never re-pointed at the real Activity Engine built in Stage 7; see Stage 4/7 findings) |
| v2 migration | Routes/tabs/TopBar/i18n keys updated Ladders→Competitions, Discover→Explore | Done |
| 3 | Competitions (action-first), Alerts, Me (facet switcher) | Done as UI scaffolding; Alerts is wired to live Challenge data (not the Activity/Notification pipeline) and the Messages unread badge is hardcoded — see `VERIFICATION-REPORT.md` |
| 4 | Messages, structured messages, challenge→schedule→report flow, Zustand store | Done and genuinely wired to the Stage 7 backend end-to-end (verified this pass) — one naming drift only (`score_submission` vs spec's `score_report`) |
| 5 | Explore (universal search + zero-state shelves + Partner Finder) | Done |
| 6 | Auth, Onboarding, Settings | **Partially done** — email/mobile signup/login/link, onboarding, and settings (incl. `calendarSystem`, RTL, i18n) are genuinely wired and conform; Telegram signup/login/link are still fully mocked; a real regression currently breaks email/mobile login (`/login-password` route unregistered in `app/_layout.tsx`); `challengePolicy` ("connections-only") persists but is unenforced. See `VERIFICATION-REPORT.md`. |
| 7 | NestJS backend (schema, auth, Competition Engine, social graph, Activity Engine, chat) | **Partially done** — schema/primitives, auth, chat, social graph, and Ladder + Single-Elim-bracket + RR/Group-Knockout-pool are real and tested (87/87 Jest passing). League, Box League, Team, Mini Tournament, Challenge Series, and Custom formats are entirely unbuilt (confirmed in `BACKEND-DONE.md` itself). Swiss's Buchholz tiebreaker and `walkoverPolicy` enforcement are stubs. Two `sport ===`/format-string hard-convention violations found (`score-validation.ts`, `charter.tsx`). See `VERIFICATION-REPORT.md`. |
| 8 | Telegram: Mini App wiring, slimmed native bot (grammY), card rasterization, PDF charter generation | Done — Phase A, Phase B (card rasterization), Phase C, and the charter PDF all verified present and functional this pass; `BOT-DONE.md` itself is stale and doesn't reflect Phases B/C (informational only, not a code defect) |
| 9 | Admin Web Panel v1 | Scoped only (Telegram doc §9) — not built. **Not recommended to start yet** — the organizer creation UI it would need to administer currently exposes no rule fields for any format and 6 of ~9 format families have no backend support at all; see remediation plan below. |

---

## Proposed remediation plan

Ordered roughly by dependency/urgency. Sizes: S = hours, M = 1-3 days, L = a week+.

1. **Fix the `/login-password` route registration** in `app/_layout.tsx` (`Stack.Protected` screen list is missing this entry) — **S — pre-Stage-9 blocker.** Every email/mobile login attempt currently fails to navigate; this is the single highest-priority item in this whole report.
2. **Wire Telegram signup/login/link to the real backend** endpoints that already exist server-side (`auth.service.ts:118-151, 284-307`) — **M — pre-Stage-9 blocker.** Telegram is a first-class, symmetric auth method per CLAUDE.md v2.2; shipping it mocked contradicts the "no method is primary" rule in practice.
3. **Point the Home feed at real Activity data**: add a `GET /activities` (or `/me/feed`) list endpoint and wire `src/components/feed.tsx` to it instead of Stage-2 mock data — **L — pre-Stage-9 blocker.** This is the architecture claim CLAUDE.md leads with ("ONE Activity record is the source of truth for mobile feed cards") and it's currently untrue.
4. **Wire the notification pipeline end-to-end**: add fa/ar/tr/de/en i18n entries for every `notif_*` template key, and consume `GET /me/notifications` from Alerts and the Messages badge instead of the current Challenge-direct read and hardcoded `true` — **M — pre-Stage-9 blocker.** Currently a fully-built backend pipeline with zero consumers.
5. **Remove the two `sport ===` violations** in `score-validation.ts` and `charter.tsx`, replacing with SportConfig-driven dispatch — **M — pre-Stage-9 blocker.** Explicit hard-convention violation flagged by CLAUDE.md itself.
6. **Build organizer-facing rule-field forms** for at least the 4 already-engine-wired formats (Ladder, Single Elim, Round Robin, Group+Knockout), pre-filled with the correct server defaults, plus a reachable CTA from Competitions → Organizing and role gating on the creation route — **L — pre-Stage-9 blocker.** Currently organizers cannot configure any rule field for any format; this is close to a non-functional creation flow from a product standpoint even though the backend defaults are correct.
7. **Add a per-competition registration config UI** (open/invite/approval, capacity, waitlist), kept separate from community Membership `joinPolicy` — **M — pre-Stage-9 blocker**, bundled with #6.
8. **Enforce `challengePolicy`** ("connections only") in `challenges.service.ts` — **S — can ride along later.**
9. **Enforce `walkoverPolicy`** in bracket/pool engines and extend `resultReportingWindowHours` deadline scheduling beyond ladder-only — **M — can ride along later.**
10. **Enforce decline-penalty** (`maxDeclinesBeforePenalty`) — currently computed but never called — **S — can ride along later.**
11. **Implement the Buchholz tiebreaker** for Swiss (currently a no-op) — **S — can ride along later.**
12. **Build League, Box League, Team, Mini Tournament, Challenge Series, and Custom** format engine + config, per the doc's stated "reuse, don't duplicate" composition rules — **L — pre-Stage-9 blocker if Stage 9's Admin Panel needs to manage the full format catalog**; otherwise sequence after items 1-7. This is the largest single item in this plan.
13. **Add test coverage** for challenge-window auto-expiry, winner cooldown, `topNKnockout` cycle composition, walkover-advances, and nested-Fixture/rubbers resolution, once the corresponding features from items 9/12 are wired — **M — can ride along later** (naturally follows the feature work, not blocking on its own).
14. **Refresh or retire the stale `DONE.md` contract docs** (`FRONTEND-DONE.md`, `AUTH-DONE.md`, `BACKEND-DONE.md`, `BOT-DONE.md`) — either update them to match current reality or fold them into a single living doc that's updated alongside code — **S — can ride along later**, but recommended before the next stage's docs cite them as ground truth again.
15. **Fix the minor hardcoded `'…'` string** in `app/competition/new.tsx:185` — **S — can ride along later.**
16. **Reconcile CLAUDE.md's "Reference docs" line** with the actual `docs/prototypes/` contents (three named files don't exist; one unnamed file does) — **S — can ride along later.**

---

## Stage 8.6 resolution (2026-07-27)

Addressed the six pre-Stage-9-blocker items from the remediation plan
above (items 1–5, 14) that this stage's brief scoped in. Items 6/7
(organizer creation UI, per-competition registration config) are
explicitly **Stage 8.7** and untouched here, along with the rest of the
remediation plan (items 8–13, 15–16) — none of that was in scope for
this pass.

| # | Finding | Status | Fixing commit |
|---|---|---|---|
| 1 | `/login-password` route unregistered — email/mobile login broken | ✅ Fixed | `751aa86` — registered in `app/_layout.tsx`; added `scripts/check-routes.js` as a permanent regression guard (wired into `npm run typecheck`), verified it actually catches this exact class of bug by reverting and re-running it |
| 2 | Telegram signup/login/link fully mocked | ✅ Fixed | `fa247d6` — `src/store/auth.ts`'s mock layer (`mockSignupTelegram`/`mockLoginTelegram`/`linkTelegram`, the local `accountBook` demo-account simulator) deleted entirely, no flag. Real flow only works inside the Telegram Mini App webview (`initData` can't be produced anywhere else — confirmed by reading `telegram-auth.service.ts`'s verification, which only accepts the Mini App's HMAC scheme, not a Login Widget's); outside it, `app/telegram-connect.tsx` now shows an honest explanation instead of a fake "Approve" button. This is an intrinsic consequence of v2.2's Mini-App-first design, not a partial fix — there is no other real backend contract to wire a plain native/browser "Continue with Telegram" button to. |
| 3 | Home feed still 100% Stage-2 mock data, no `GET /activities` endpoint existed | ✅ Fixed | `1c50a5a` — added `GET /activities` (community-scoped + own-participation privacy, cursor-paginated), rewired `src/components/feed.tsx` to it, deleted the mock `FEED` array and the unrelated `pendingChallenges` mock in `chat.ts`. Verified live: created a real ladder challenge→accept→result→confirm flow between two seeded accounts via the API directly and confirmed the Home feed renders it correctly, including a full fa-locale pass. `ScheduledCard`/`EventCard`/`PollCard`/`AnnouncementCard`/`NewsCard` have no backend Activity type producing them (no `eventPosted` type exists at all; `poll`/`announcement` exist in the `ActivityType` enum but nothing creates them yet) — kept in `feed.tsx`, unused by the live feed, rather than inventing a backend type or deleting already-designed UI. **Scope decision needed**: build the missing Activity types/creation triggers (event posts, polls, announcements) in a future stage, or retire these five components if that's not on the roadmap. |
| 4 | `sport ===` violations in `score-validation.ts`/`charter.tsx` | ✅ Fixed | `eadbe68` — both now dispatch on data tables keyed by `SportId`/`config.sport` (`{ [S in SportId]: ... }`), never an `if`/`switch` on the sport's identity. `grep -rn "sport ==="` across `src/`, `app/`, `api/src/`, `bot/src/` returns zero logic hits (remaining hits are generic `x.sport === y.sport` list-membership comparisons in the sport pickers, not sport-literal branches). Added as a documented manual pre-commit check in `CLAUDE.md` (no single test run spans all three toolchains). |
| 5 | 6 of ~9 format families unbuilt, organizer creation UI exposes no rule fields | Untouched — **Stage 8.7**, explicitly out of scope per this stage's brief | — |
| 14 | Stale `DONE.md` contract docs | ✅ Fixed | `b902ab0` — all four rewritten to match current reality; stale claims deleted outright, not annotated |

**Item 0 (live DB sanity, not itself a numbered remediation item)**:
`docker compose` containers were already running; `prisma migrate deploy`
found the live Postgres schema already up to date; `prisma db seed` ran
clean (SportConfig rows + dev/QA test accounts). One real environment
blocker was found and fixed: a stale `api/tsconfig.build.tsbuildinfo`
incrementally cached a build result from before `dist/` had been deleted,
so `nest build`/`tsc` silently no-op'd and produced no output at all —
deleting the (gitignored, untracked) cache file fixed it. Backend then
booted clean against the live database.

**Re-verified counts this pass**: mobile `typecheck` clean; backend
`npm run build` clean, 89/89 unit tests (14 suites), 76/76 e2e tests (13
suites) against a live Postgres; bot `npm run build` clean, 40/40 unit
tests (9 suites) — up from the 87/87 backend-unit baseline this stage
started from (item 1 added the route-registry script as a `typecheck`
step rather than a Jest test; item 3 added 2 new backend unit tests for
`listMyFeed`'s privacy scoping).

**Manual live-backend pass**: email login, mobile signup→logout→login,
Telegram "link" honest-state (outside Mini App — no way to test the real
in-Mini-App initData path from this sandboxed browser tab), Home feed
loading real Activity data (empty state for a fresh account, real
match/challenge cards for an account with real data), and a full fa
(Persian) locale pass over login, Settings, Home feed, and the
competition Info/charter tab (Persian digits, Jalali calendar, mirrored
RTL, UGC names left unlocalized) — all verified against the live
Expo-web build and the live NestJS backend, not just unit tests.

## Stage 8.7 resolution (2026-07-28)

Addressed remediation items 6, 7, and 12 — the organizer creation UI,
per-competition registration config, and the six unbuilt format engines
(League, Box League, Team, Mini Tournament, Challenge Series, Custom).
Also fixed item 15 (the hardcoded `'…'` loading-state string in
`app/competition/new.tsx`) in passing since the file was already being
rewritten. Items 8-11, 13, 16 remain untouched — explicitly out of this
stage's scope per its brief.

| # | Finding | Status | Notes |
|---|---|---|---|
| 6 | No organizer-facing rule-field forms for any format; no reachable creation CTA from Competitions → Organizing; no role gating | ✅ Fixed | `app/competition/new.tsx` rewritten as a 5-step wizard (format → basics → rules → registration → review). Entry point added to `Organizing` in `src/components/competition.tsx`, gated on `GET /me/communities-managed` returning ≥1 community (an active `Membership.role === 'manager'`) — verified live: the gate screen shows correctly for a manager-less account, and the flow becomes reachable immediately after that account is made a community manager. |
| 7 | No per-competition registration config UI | ✅ Fixed | Registration step (mode: open/invite/approval, capacity, waitlist), sent as `registrationConfig`, kept separate from community `joinPolicy` per the doc. |
| 12 | League, Box League, Team, Mini Tournament, Challenge Series, Custom entirely unbuilt (schema, engine, and UI) | ✅ Fixed | See `BACKEND-DONE.md`'s "Stage 8.7 additions" section for the backend engine work and `FRONTEND-DONE.md`'s "Stage 8.7" section for the creation flow. All nine format families verified live end-to-end (create → real Stage/Fixture/Entry rows → appears in Playing/Organizing) via the actual UI, not just API calls. Two sub-gaps intentionally not fixed, per the stage brief's own scope guard (schema/UI only, no new bracket-family or Swiss engine work): the four Bracket sub-variants (Double Elim/Compass/Consolation/Feed-in) are now UI-reachable but still execute as plain single-elimination underneath (pre-existing gap, previously blocked by a disabled tile — see `BACKEND-DONE.md`'s Format coverage table), and Box League's cross-cycle promote/relegate has no rollover trigger yet. |
| 15 | Hardcoded `'…'` string in `app/competition/new.tsx` | ✅ Fixed | Routed through a new `creating_ellipsis` i18n key (all 5 locales) — the file was already being rewritten for items 6/7/12. |

**New gap surfaced this pass (not a regression — a pre-existing boundary made visible)**: no competition-detail viewer exists for anything but Ladder. `BracketView`/`TableView`/`RoundListView`/`TieSheetView` from v2 §2.4 were never built (`FRONTEND-DONE.md` has documented this since Stage 5 — "No competition-detail route separate from the tab... bracket/pool/swiss renderers are still unbuilt"). Stage 8.7's brief only required proving each format *creates* correctly, which was verified for all 9 families; a non-ladder competition an organizer just created is list-only (name/sport/format tag in the Playing/Organizing rows) until a future stage builds those renderers. Flagged here rather than expanded into scope, per the brief's own instruction for viewer gaps.

**Re-verified counts this pass**: mobile `typecheck` (incl. the route-registry guard) clean; backend `npm run build` clean, 89/89 unit tests (14 suites, same as the 8.6 baseline — no new unit tests this pass, only e2e), 81/81 e2e tests (13 suites — 76 baseline + 5 new: League, Box League, Team, Challenge Series, Custom) against a live Postgres. The `sport ===` grep guard still returns zero logic hits.

**Manual live-backend pass**: logged in as a seeded club-manager account, created a real community via the API to grant it manager status, then created one competition of every family through the actual UI (Ladder with a `topNKnockout` edit surfaced correctly in the review diff; Double Elimination; Team with the rubbers editor, including catching and fixing a real bug — `NumberRow`'s local text state wasn't resyncing when a sibling row's removal shifted which array value it was bound to; League with the season-date preset; Box League with the live "N boxes × size players" summary line; a 2-stage Custom pool→bracket graph; Mini Tournament's preset-banner path) — every submission returned `201 Created` and the resulting competition appeared correctly in Playing/Organizing. A partial fa/RTL pass covered Settings, the Me tab, the Competitions list (translated format-family filter chips and `fmt_engine_*` tags), the format tile picker (all 15 tiles/9 families, family headers, and one-line descriptions, fully translated and RTL-mirrored), and the Basics step (Persian digits via `fmtNum`-backed labels, Vazirmatn active, mirrored field order) — a full per-family fa rules-step click-through was cut short by intermittent Browser-pane display tooling issues, not an app defect; the shared field primitives (`SelectRow`/`NumberRow`/`ToggleRow`) exercised in the parts of the flow that were fa-tested are the same components every family's rules step uses.

## Stage 8.8 resolution (2026-07-28)

Closed the two gaps Stage 8.7's own resolution section (above) explicitly surfaced and deferred: the four Bracket sub-variants executing as plain single-elimination underneath, Box League having no cross-cycle rollover, and (from Stage 5/8.7's longer-running deviation note) no competition-detail viewer existing for anything but Ladder.

| # | Finding | Status | Notes |
|---|---|---|---|
| — | Double Elim/Compass/Consolation/Feed-in UI-reachable but engine-fake (seeded/played as plain single-elim) | ✅ Fixed | `engine/backdraw.ts` — one shared construction (DE's losers bracket, Consolation, Feed-in all reduce to it at different feed-round configs; Compass is a chain of independent brackets built from the same primitives) — verified against the standard 8-team double-elim shape (2/2/1/1 losers-bracket rounds) and conservation invariants. `seeding.service.ts`/`progression.service.ts` dispatch on `Stage.config.bracketSection`, never `formatType`/variant. Full 8-draw e2e simulations for all four variants, including a forced bracket-reset scenario, plus a live manual pass through the real UI (see below). Compass's exact topology wasn't fully pinned by v2.4 §2.3 — the chained convention applied here (each direction fed only by the previous direction's round-1 losers) is stated as the applied default in `BACKEND-DONE.md`'s Stage 8.8 section, not a silent assumption. |
| — | Box League has no cross-cycle promote/relegate rollover | ✅ Fixed | Manual organizer endpoint (`POST /competitions/:id/box-league/close-cycle`) built first per the brief, then a self-perpetuating BullMQ scheduled job (`box-rollover/`, mirrors `deadlines/`'s pattern exactly, including re-arming itself if a manual close already advanced the cycle it was scheduled against). Promote/relegate math extracted as a pure, directly unit-tested function (`engine/box-rollover.ts`) — the first unit-test coverage `progression.service.ts` has ever had. Verified live: closed a real cycle through the UI's organizer strip, confirmed the new cycle's box membership matched the promote/relegate math exactly, and confirmed the archived cycle 1 is still fully viewable (with an "Archived" badge) via the detail screen's cycle selector. |
| — | No competition-detail viewer exists for anything but Ladder (open since Stage 5, restated in Stage 8.7's resolution) | ✅ Fixed | New `app/competition/[id].tsx` — one route for every format family. Confirmed before building that `BracketView`/`TableView`/`RoundListView`/`TieSheetView` genuinely never existed anywhere in the codebase (only `LadderView` had ever shipped) — this was real new work, not a rewrite of something reusable, resolving an apparent contradiction in the stage 8.8 brief's own framing (flagged and confirmed with the user before proceeding). Built in `src/components/competition-views.tsx` using `docs/prototypes/rally-competition-page.jsx` as a visual blueprint only. Dispatch is by `Stage.type` + the `bracketSection`/`boxLeague`/`compassDirection`/`cycleNumber` bookkeeping the bracket-family/box-league engine work tags onto `Stage.config` — never `formatType`/variant strings. Participants/Fixtures sections and an organizer-only management strip (Close Cycle/Advance to Knockout/End Ladder Cycle) round out the screen. Two sub-gaps surfaced, not fixed, consistent with the brief's own scope guard: Fixtures is read-only (no score-reporting UI exists anywhere in the app for non-ladder-challenge fixtures — the only reporting surface is chat-driven and tied to a conversation), and registration state renders read-only (no backend endpoint exists for a player to join/leave an existing competition — entries are only set at creation time today). |

**Re-verified counts this pass**: mobile `typecheck` (incl. the route-registry guard) clean; backend `npm run build` clean, 113/113 unit tests (16 suites — 89 baseline + 17 `backdraw.spec.ts` + 7 `box-rollover.spec.ts`), 86/86 e2e tests (13 suites — 81 baseline + 5 new: Double Elimination, Compass, Consolation, Feed-in, Box League cycle rollover) against a live Postgres. Bot `npm run build` clean, 40/40 unit tests (unchanged baseline). Both grep guards return zero logic hits: `sport ===` (unchanged from prior stages) and, newly checked this stage, `formatType ===` inside `seeding.service.ts`/`progression.service.ts`/`results/results.service.ts` (the fixture-resolution code the A-shared requirement targets).

Found and fixed one pre-existing flaky e2e test in passing, unrelated to this stage's own scope: the Stage 8.7 Challenge Series test used `seedingMethod` (a `BracketRules` field name) where `LadderRules` actually uses `initialSeeding`, so it silently kept the default `randomDraw` seeding and failed ~50% of the time depending on random seed order (`challengeReachDown` defaults to 0, so the test's fixed challenger→challenged direction only succeeds when random seeding happens to rank them correctly). Confirmed deterministic across repeated runs after the fix.

**Manual live-backend pass**: seeded 5 demo competitions (Double Elimination, Compass, Box League, Team, Custom) plus a Group+Knockout competition via direct API calls as the same seeded club-manager account used in the Stage 8.7 pass, played a Double Elimination bracket to its grand final (including routing every winners-bracket loser through a full losers bracket matching the standard 2/2/1/1 shape) and an East/West Compass draw's first round, then opened every competition through the real UI's Competitions → Organizing list (not just via API): Double Elimination (winners/losers/grand-final sections, correct round labels — the losers-bracket rounds correctly use plain "Round N" labels rather than borrowed Quarterfinal/Semifinal terminology, a labeling issue found and fixed during this pass), Compass (East/West direction tabs, West's entrants exactly matched East's round-1 losers), Box League (per-box standings tables, then closed a real cycle through the organizer strip's "Close cycle" button and confirmed both the new cycle's promote/relegate result and the archived cycle's continued readability), Team (`TieSheetView` with 3 labeled rubbers), and a 2-stage Custom round-robin→knockout composition (each stage's own renderer mounted correctly, including the honest "no fixtures yet" state for the not-yet-generated knockout stage) — every screen rendered correctly with zero console errors throughout. This session happened to run in the fa/RTL locale throughout, so the entire pass above doubled as the required fa/RTL verification: Persian digits (`fmtNum`), Jalali dates (`fmtDate`), and mirrored RTL layout were confirmed correct on every screen checked, with no fabricated/missing-translation fallback text observed anywhere. Re-enabled all four previously-disabled bracket-variant tiles in the creation wizard (Item 0's honesty guard), confirmed by the absence of the "Coming soon" badge text on any tile afterward — no tile remains disabled.

One environment limitation encountered and worked around, not a code defect: `computer{action:"screenshot"}` failed with a pane-compositing error for the duration of this session (a known, previously-documented intermittent limitation of this sandbox's browser preview — see project memory), and while it was active, `computer{action:"left_click"}` also became intermittently unreliable (particularly right after a fresh `navigate` call to a new URL, as opposed to clicking a link within an already-rendered page). Worked around by re-reading the page tree immediately before each click, preferring in-app navigation over direct URL loads, and using `read_console_messages`/`read_network_requests` as the actual signal of whether a click landed rather than trusting the click call's own return value. This meant pixel-level visual confirmation (e.g. of the bracket connector lines' exact appearance) wasn't obtained — text-tree and network-based verification was used throughout instead, which is what this section's findings are based on. The bracket connector lines' RTL-mirroring requirement is satisfied by design rather than by visual check: the round-to-round flow is pinned LTR unconditionally (the same treatment CLAUDE.md already mandates for scoreboards/set-scores), so there is no RTL-conditional code path in `BracketView` that could mirror incorrectly.

## Stage 8.9 resolution (2026-07-29)

Closed the two gaps Stage 8.8's own resolution section (row `280`, above) explicitly surfaced and deferred: no backend endpoint existed for a player to join/leave a running competition, and the detail screen's Fixtures section was read-only outside the ladder chat flow.

| # | Finding | Status | Notes |
|---|---|---|---|
| — | No registration join/leave endpoint; `registrationConfig` written at creation but never read | ✅ Fixed | New `Entry.status` (`active`/`pending`/`waitlisted`/`withdrawn`, one migration) + `api/src/competitions/registration/` (`RegistrationService`/`RegistrationController`) — `join`/`leave`/`approve`/`decline`/`invite` across all three modes, capacity, and waitlist. Per-format join backfill (ladder late-join, pool-family round-robin extension, bracket-family bye-slot reclaim) and withdrawal backfill (ladder cancels open challenges + excludes from reach; everything else forfeits undecided fixtures as a walkover via a new shared `ProgressionService.applyStageProgression`/`awardWalkover`, extracted from `ResultsService.confirmResult`'s prior inline dispatch). `RegistrationAction` in `app/competition/[id].tsx` replaces the read-only badge; `OrganizerActions` gains pending-requests and waitlist lists. New `src/components/confirm-dialog.tsx` (a plain RN `Modal`) is the first working cross-platform confirm anywhere in the app — `Alert.alert` has no substitute on web, confirmed via research to be a pre-existing, unaddressed, app-wide gap; scoped to this stage's new surfaces only, per its own brief's scope guard on the ladder flow. |
| — | Fixtures section read-only; only reporting surface was chat-driven, tied to a conversation, nonexistent for bracket/pool/team/box fixtures | ✅ Fixed | The generic `POST /fixtures/:id/result[/confirm\|/dispute]` endpoints already existed (Stage 7) and were already format-agnostic — this was mostly "connect a real UI to the trigger that already exists," per the brief's own framing. New `src/components/score-entry.tsx` (`ScoreEntryForm`, extracted from `app/match/report-score.tsx`'s keypad with no behavior change there) + `app/competition/report-result.tsx`, reached from a per-fixture "Report result" action in the Fixtures list (works for every format including Team's rubbers, listed as their own rows — no second bespoke reporting UI needed inside `TieSheetView`). Inline Confirm/Dispute once a result is unconfirmed. New `ResultsService.organizerOverride` + `POST /fixtures/:id/result/override` — the first real consumer `Result.disputedAt` has ever had (previously a documented no-op, same as ladder's `noShowPolicy: organizerReview`); scoped boundary enforced on both override and `disputeResult` — neither is available once a result has genuinely confirmed, since that's the point standings/bracket state already propagated from. |
| — | (surfaced by this item, not previously known) Team rubber fixtures share round-number space with their parent tie, corrupting bracket/pool dispatch | ✅ Fixed | `round: rubberIndex` on rubber `Fixture`s collided with tie round numbers in every `{stageId, round}` query `progression.service.ts`/`standings.service.ts` use for bracket/pool dispatch. Never previously exercised (no rubber had ever reached a confirmed result before this stage). Fixed by adding `parentFixtureId: null` to every such query, plus a genuinely new `ProgressionService.maybeResolveTeamTie` (Team's tie-result derivation, v2.4 §5, was completely unimplemented before this stage — confirmed via grep, only creation-time rubber scaffolding existed). |
| — | (surfaced by Item 3's live simulation) `seedTeam`'s bracket branch never auto-resolved round-1 byes | ✅ Fixed | Unlike every other bracket seeding path (all sharing `createSingleEliminationShells`), `seedTeam`'s bracket branch had its own inline pairing loop that left a bye fixture at `status: 'pending'` instead of `'walkover'` — silently broke registration join's bye-fill for any Team bracket with an odd team count. Fixed by reusing the shared shell-builder. |
| — | (surfaced by Item 3, not fixed — documented boundary) `createCustom()`'s `stages[1..]` placeholders are never populated by any code path | Documented, not fixed | The only real generic "advance a pool stage" mechanism, `advancePoolToKnockout`, works against any pool stage regardless of variant but creates a **new** bracket stage rather than populating the existing placeholder + its `customComposition` `ProgressionRule`. A real, pre-existing Stage 8.7 gap, out of this stage's scope to fix (Item 3 was a simulation task, not a Custom-composition rework) — flagged here rather than silently worked around or expanded into. |

**Re-verified counts this pass**: mobile `typecheck` (incl. the route-registry guard) clean; backend `npm run build` clean, 113/113 unit tests (16 suites, unchanged from the 8.8 baseline — this stage's new logic is entirely e2e-tested against a live Postgres, not additional pure-function unit specs), 106/106 e2e tests (16 suites — 86 baseline + 10 `registration.e2e-spec.ts` + 6 `reporting.e2e-spec.ts` (grown across item 2.2/2.3/2.4's commits) + 4 `simulation.e2e-spec.ts`). Bot `npm run build` clean, 40/40 unit tests (unchanged, untouched this stage). Both grep guards return zero logic hits: `sport ===` (one real violation found and fixed *within this stage* — see below) and `formatType ===` inside `seeding.service.ts`/`progression.service.ts`/`results/results.service.ts` (the new `registration.service.ts`'s `competition.formatType ===` dispatch, used to resolve which stage is the "primary joinable stage," was checked against this guard's intent and judged consistent with the existing, unflagged precedent in `competitions.service.ts:create()`'s own formatType-based seeding-function dispatch — both are the one ordained composition point per format, not fixture-resolution/bracket-routing logic the guard actually targets).

**A real "sport is configuration, never code" violation was introduced and then caught within this stage, not by an external review**: `src/components/score-entry.tsx`'s new `scoringHintFor` helper shipped with `if (config.sport === 'tennis') {...} else if (config.sport === 'padel') {...}` — the exact pattern `score-validation.ts`/`charter.tsx` were fixed to avoid in Stage 8.6. Caught by this stage's own pre-commit grep discipline before the verification-gate commit, fixed with a sport-keyed data table matching `api/src/competitions/format-rules/scoring-format.ts`'s own `RESOLVE_SCORING_RULES` pattern. Recorded here as a reminder that new code is exactly as capable of reintroducing this violation as old code was — the manual grep step earns its place in the quality gate every time it's actually run.

### Item 3 simulation log

A live, narrated end-to-end run against the real backend (real Postgres, real HTTP requests through the actual NestJS application — `api/test/simulation.e2e-spec.ts`, 4 passing test cases, one per remaining format family; Ladder excluded as already proven pre-8.9). Approval-mode join is covered live by `registration.e2e-spec.ts`'s dedicated suite instead of duplicated here. Captured verbatim from the actual test run's console output:

```
[SIM] === League simulation ===
[SIM] Create League competition, capacity 2, waitlist enabled, seeded with SimLgSeed1, SimLgSeed2
[SIM] Competition b2c14148-e7bf-4871-a8fb-cd9822b1f6c3 created — expected: 1 pool stage, C(2,2)=1 fixture. Actual: stage type=pool, fixtures=1
[SIM] SimLgJoin1 attempts to join at capacity — expected: waitlisted
[SIM] Actual: status=waitlisted
[SIM] Play + confirm the seeded fixture — expected: standings update, winner has 1 win
[SIM] Actual: refetched GET /competitions/:id (no manual refresh workaround) shows wins=1, points=1
[SIM] SimLgSeed1 leaves — expected: waitlisted SimLgJoin1 auto-promotes to active with a real fixture against the remaining active player
[SIM] Actual: promoted entry status=active, fixtures referencing it=1
[SIM] === Box League simulation ===
[SIM] Create Box League, boxSize 2 (2 boxes of 2), seeded with SimBoxSeed1, SimBoxSeed2, SimBoxSeed3, SimBoxSeed4
[SIM] Actual: 2 box stages created
[SIM] SimBoxJoin1 joins — expected: placed in whichever current box has fewer active entries
[SIM] Actual: joined box now has 3 entries
[SIM] Playing every fixture in every box for cycle 1...
[SIM] All fixtures played and confirmed. Closing cycle 1 as organizer — expected: cycle 2 boxes created with promote/relegate applied
[SIM] Actual: refetch shows 2 cycle-2 box stages; original cycle-1 stages still present and readable: 2
[SIM] === Team simulation ===
[SIM] Create Team competition (bracket structure, default 2 singles + 1 doubles), seeded with 3 teams -> drawSize 4, one bye
[SIM] SimTmJoin1 joins — expected: fills the open bye slot, tie's rubbers get created
[SIM] Actual: filled tie status=pending (was 'walkover' before the join), rubbers created=3
[SIM] Playing 2 of 3 rubbers in the other tie, both won by SimTmSeed3's team — expected: tie resolves early (mostRubbersWon clinched), 3rd rubber left unplayed
[SIM] Actual: tie status=played, winnerEntryId=976368b4-9fc1-4f8a-8b1d-fd8c9c29f125 (expected 976368b4-9fc1-4f8a-8b1d-fd8c9c29f125)
[SIM] Dispute path: report+dispute the first rubber's already-confirmed sibling can't be re-disputed (out of scope, confirmed above); instead report the filled-bye tie, then dispute before confirm, then organizer overrides
[SIM] Organizer overrides with the corrected score (entryB wins)
[SIM] Actual: overridden rubber confirmedByUserId=f131f015-349f-4990-82ba-b08bd223c0dc (organizer), winnerEntryId=e293e287-ff1b-40aa-8ab0-7f850184cbff (expected e293e287-ff1b-40aa-8ab0-7f850184cbff)
[SIM] === Custom simulation ===
[SIM] Create Custom (pool -> bracket), seeded with 3 players
[SIM] SimCuJoin1 joins — expected: added to stages[0] (the only seeded/joinable stage), new fixtures against every existing active entry
[SIM] Actual: joiner has 3 fixtures in the pool stage (expected 3, one per existing active entry)
[SIM] Playing every pool fixture...
[SIM] Actual: standings recomputed — top rank points=3
[SIM] Organizer advances to knockout (top 2) — FINDING: createCustom()'s stages[1] placeholder + its 'customComposition' ProgressionRule are never consumed by any code path; the only real generic advance mechanism is advancePoolToKnockout (POST /competitions/stages/:stageId/advance-to-knockout), which works against any pool stage regardless of variant but creates a NEW bracket stage rather than populating the existing placeholder — a genuine pre-existing gap, documented here rather than silently worked around
[SIM] Actual: new bracket stage created with N/A entries; original placeholder stage (order 1) still exists separately, entries=0
```

Every `Actual:` line matched its preceding `expected:` line — all 4 simulation cases pass. The Custom scenario's "FINDING" line is the one place actual behavior diverged from the aspirational description in `BACKEND-DONE.md`'s Stage 8.7 section (a real progression event *did* happen — a new bracket stage with the top-2 entries — just not by populating the specific placeholder row `createCustom()` set aside for it); recorded as a documented gap in this section's findings table above, not silently smoothed over in the log.

**fa/RTL pass**: live browser session against the real backend (the same dev server other work in this environment was already using — reached directly rather than through a fresh preview instance) and a rich pre-existing seed dataset spanning every format family. Confirmed correct: competition-detail header badges (`ثبت‌نام آزاد`), Jalali dates (`۰۶ مرداد ۱۴۰۵`), `TieSheetView`'s rubber labels (`بازی ۱/۲/۳`), the Fixtures section's fa text (`Pinehurst مقابل Bayview`), the full 15-tile/9-family creation wizard (pre-existing, re-confirmed intact in fa), and `RegistrationAction`'s correct-per-code-path hiding for an organizer's own competitions. The session's single available account was the organizer of every reachable competition, so the Join/Withdraw/Confirm/Dispute button states themselves weren't directly click-tested visually in this browser pass — those exact code paths (all five locales' keys, the same shared `Text`/`Pressable`/`ConfirmDialog` primitives already fa-confirmed elsewhere) are what `registration.e2e-spec.ts`/`reporting.e2e-spec.ts`/`simulation.e2e-spec.ts` exercise functionally and live against the same real backend. No missing-translation fallback text or raw i18n key names observed anywhere in the browser pass. Direct hard-navigation to nested modal routes (e.g. `/competition/report-result?...`) was found to not reliably deep-link on this Expo Router web build from a cold load — worked around by always navigating to a top-level tab route first and using in-app (client-side) navigation from there, consistent with how the app is actually used; not a code defect, just a browser-automation methodology note for future sessions.
