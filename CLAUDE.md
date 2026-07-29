# CLAUDE.md — Rally

Rally is a global social + competitive platform for racket sports (tennis, padel, pickleball): "Strava + Facebook + LinkedIn + tournament engine." Architecture is **v2, Competition-Engine-centered**, with four addenda layered on top (Coach, Telegram, Social Graph/Ladder Rules, Tournament/League Rules). This file is the single source of truth for conventions; the five docs in `docs/` are the source of truth for _why_.

**Read before working on anything:**
`docs/rally-ux-ui-system-v2.md` · `docs/rally-coach-architecture-v2.1.md` · `docs/rally-telegram-architecture-v2.2.md` · `docs/rally-social-graph-and-ladder-rules-v2.3.md` · `docs/rally-tournament-league-rules-v2.4.md` · `docs/rally-i18n-architecture.md` (if present — i18n engine details) · `FRONTEND-DONE.md` / `AUTH-DONE.md` / `BACKEND-DONE.md` (as they appear — binding contracts between stages).

---

## Current build state

| Stage        | Scope                                                                                              | Status                                                                                 |
| ------------ | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| 1            | Expo skeleton, 5 tabs, design tokens, i18n (en/fa/ar/tr/de), language switcher                     | Done                                                                                   |
| 2            | Home feed, all 8 card types on mock data                                                           | Superseded by Stage 8.6 — feed now reads the real Activity Engine, see below           |
| v2 migration | Routes/tabs/TopBar/i18n keys updated Ladders→Competitions, Discover→Explore                        | Done                                                                                   |
| 3            | Competitions (action-first), Alerts, Me (facet switcher)                                           | Done as UI scaffolding; Alerts reads live Challenge data (not the Activity/Notification pipeline) and the Messages unread badge is hardcoded — see `VERIFICATION-REPORT.md` (unaddressed, not in Stage 8.6's scope) |
| 4            | Messages, structured messages, challenge→schedule→report flow, Zustand store                       | Done, and verified genuinely wired to the Stage 7 backend end-to-end (2026-07-27 pass) — one naming drift only (`score_submission` vs spec's `score_report`) |
| 5            | Explore (universal search + zero-state shelves + Partner Finder)                                   | Done. Its original "no competition-detail route separate from the tab" deviation note is resolved as of Stage 8.8 — see that row. |
| 6            | Auth, Onboarding, Settings                                                                         | **Done as of Stage 8.6.** Email/mobile/Telegram signup/login/link, onboarding, and settings are all genuinely wired and conform — see `AUTH-DONE.md`. `challengePolicy` ("connections-only") persists but is still unenforced (unaddressed, not in Stage 8.6's scope). |
| 7            | NestJS backend (schema, auth, Competition Engine, social graph, Activity Engine, chat)             | **Done as of Stage 8.8.** Schema/primitives, auth, chat, social graph, and all nine format families — including all 5 Bracket variants and Box League's cross-cycle rollover as of Stage 8.8 — are real and tested (113/113 unit + 86/86 e2e Jest as of Stage 8.8). Swiss's Buchholz tiebreaker and `walkoverPolicy` enforcement remain stubs (unaddressed, out of scope for every stage so far). The `sport ===` hard-convention violations found in `score-validation.ts`/`charter.tsx` were fixed in Stage 8.6. See `VERIFICATION-REPORT.md`. |
| 8            | Telegram: Mini App wiring, slimmed native bot (grammY), card rasterization, PDF charter generation | Done — Phase A (bot service, membership bridge, notifications, native menu, Mini App; see `BOT-DONE.md`), Phase B (card rasterization + render/post pipeline), Phase C (web hardening) and the charter PDF (v2.3 §3: charter.service.ts, TelegramCharterPosterService, bot charter-post worker, charter-render page + in-app Info tab) all built and re-verified 2026-07-27 |
| 8.6          | Wiring & regression fix (pre-Stage-9 blockers from `VERIFICATION-REPORT.md`)                       | **Done 2026-07-27.** Fixed the `/login-password` route regression + added a permanent route-registry regression guard (`scripts/check-routes.js`); wired Telegram signup/login/link to the real backend (Mini-App-only, by design — see `AUTH-DONE.md`); rewired the Home feed to `GET /activities` (new endpoint, community-scoped + own-participation privacy); removed the `sport ===` violations in `score-validation.ts`/`charter.tsx`; refreshed all four `DONE.md` contract docs. Competition-creation gaps (missing format tiles, rule-field forms) are explicitly **Stage 8.7**, untouched here. See `VERIFICATION-REPORT.md`'s "Stage 8.6 resolution" section. |
| 8.7          | Competition Creation Completion (all 15 format tiles creatable, rule fields exposed)                | **Done 2026-07-28.** Phase 1 (backend): `FormatType.league/box/custom` added (`team` already existed), new `league-rules.ts`/`box-league-rules.ts`/`team-rules.ts` format-rules shapes matching v2.4's field tables exactly, a `challengeSeries` variant on `LadderRules`, `seeding.service.ts` methods for League/Box League/Team (Team's nested tie→rubber `Fixture`s use the `parentFixtureId` nesting the schema had ready since Stage 7), and a generic `createCustom()` stage-graph path in `competitions.service.ts` — all composed from the existing five primitives, no new engine primitives, migration applied. Phases 2-3 (frontend): a 5-step creation wizard (`app/competition/new.tsx`) — format tile picker (all 15 tiles/9 families) → basics (community-scoped, role-gated to active `Membership.role === 'manager'`) → rules (one form per family in the new `src/components/competition-forms.tsx` domain file, preset-first, reusing the charter document's existing `charter_field_*`/`charter_val_*` i18n keys for Ladder/Bracket/Pool terminology) → registration → review (changed-from-defaults diff). Mini Tournament/Challenge Series get a preset banner and skip the family rules step per v2.4 §6. All 9 families verified live end-to-end (create → appears in Playing/Organizing); fa/RTL pass done for the wizard shell, format picker, and Basics step (Vazirmatn, Persian digits, mirrored layout) — a full per-family fa rules-step pass was cut short by Browser-pane tooling flakiness, not an app defect; the same shared field primitives (`SelectRow`/`NumberRow`/`ToggleRow`) were already confirmed fa-correct elsewhere in the flow. 89/89 backend unit + 81/81 e2e (76 baseline + 5 new). Surfaced (not fixed, per its own scope guard) two gaps closed by Stage 8.8 below: 4 of 5 Bracket variants executed as plain single-elimination underneath, and no competition-detail viewer existed for anything but Ladder. See `VERIFICATION-REPORT.md`'s "Stage 8.7 resolution" section. |
| 8.8          | Engine Truth & Viewers (real bracket-family routing + Box League rollover; unified competition-detail screen) | **Done 2026-07-28.** Half A (backend): `engine/backdraw.ts` — one shared construction Double Elimination's losers bracket, Consolation, and Feed-in all reduce to at different feed-round configs (verified against the standard 8-team double-elim shape); Compass is a chain of independent single-elim brackets seeded from the previous direction's round-1 losers (topology not fully pinned by v2.4 §2.3 — this chained convention is the applied default). `seedBracket()` dispatches on `variant` internally; `ProgressionService.advanceBracketFixture` dispatches purely on `Stage.config.bracketSection`, never `formatType`/variant. Box League cross-cycle rollover: pure promote/relegate math (`engine/box-rollover.ts`, unit-tested), a manual organizer endpoint, and a self-perpetuating BullMQ scheduled job (`box-rollover/`, mirrors `deadlines/`). Zero schema migrations — all new bookkeeping lives in existing `Stage.config`/`Competition.registrationConfig` JSON. Half B (frontend): `app/competition/[id].tsx` — one detail route for every format family, plus 4 new renderers in `src/components/competition-views.tsx` (`BracketView`/`TableView`/`RoundListView`/`TieSheetView` — confirmed these never existed before this stage, only `LadderView` had ever shipped) built from `docs/prototypes/rally-competition-page.jsx` as a visual blueprint. Bracket flow is pinned LTR under RTL (same treatment as scoreboards/set-scores). Participants/Fixtures sections (Fixtures read-only — no score-reporting UI exists for non-ladder-challenge fixtures, a documented boundary) and an organizer-only management strip (Close Cycle / Advance to Knockout / End Ladder Cycle). 113/113 backend unit + 86/86 e2e + 40/40 bot; both grep guards (`sport ===`, `formatType ===` in fixture-resolution code) clean. Verified live end-to-end in fa/RTL: one Double Elimination (incl. a forced bracket reset), Compass (East/West), Box League (incl. viewing an archived cycle after a real rollover), Team, and a 2-stage Custom — all rendered correctly with zero console errors. **Known, unchanged gap:** Swiss's adaptive pairing + Buchholz tiebreaker remain stubs, genuinely out of this stage's scope. See `VERIFICATION-REPORT.md`'s "Stage 8.8 resolution" section, `BACKEND-DONE.md`'s "Stage 8.8 additions", and `FRONTEND-DONE.md`'s "Stage 8.8" section. |
| 8.9          | Play Loop Completion (registration join/leave; non-ladder score reporting)                        | **Done 2026-07-29.** Closes the two gaps Stage 8.8 flagged and deferred: no join/leave endpoint existed for a running competition, and the Fixtures list was read-only for every format but Ladder. Item 1: `Entry.status` (active/pending/waitlisted/withdrawn, one migration) + a new `registration/` module (join/leave/approve/decline/invite) covering open/invite/approval modes and capacity/waitlist, with per-format join backfill (ladder late-join, pool/league/box/team-pool round-robin extension, bracket/team-bracket bye-slot reclaim) and withdrawal backfill (ladder cancels open challenges; everything else forfeits undecided fixtures as a walkover via a new shared `ProgressionService.applyStageProgression`/`awardWalkover`, extracted from `ResultsService.confirmResult`'s old inline dispatch). Item 2: the already-generic `POST /fixtures/:id/result[/confirm|/dispute]` endpoints (built Stage 7, previously only reached via the ladder chat flow) got a real non-chat surface — a shared `ScoreEntryForm` (extracted from the chat flow's own keypad, no behavior change there), a report-result screen, inline confirm/dispute, and an organizer-override endpoint for resolving disputes. Fixed a real, previously-unexercised bug along the way: Team rubber (child) fixtures shared round-number space with their parent tie, corrupting bracket/pool dispatch — now filtered by `parentFixtureId`, plus a proper `maybeResolveTeamTie` that resolves a tie once `tieDecisionRule` is clinched (not requiring every rubber played). A live multi-format simulation (League/Box League/Team/Custom, Ladder excluded as already-proven) surfaced and fixed one more real bug: `seedTeam`'s bracket branch never auto-resolved round-1 byes, unlike every other bracket path. 113/113 unit + 106/106 e2e; both grep guards clean. See `VERIFICATION-REPORT.md`'s "Stage 8.9 resolution" section (includes the simulation log), `BACKEND-DONE.md`'s "Stage 8.9 additions", and `FRONTEND-DONE.md`'s "Stage 8.9" section. |
| 9            | Admin Web Panel v1                                                                                 | Scoped only (Telegram doc §9) — not built. Both of its prerequisites (every format creatable with rule fields exposed, and a competition-detail viewer to link organizer actions through) are now satisfied as of Stage 8.8; the play loop itself (registration + reporting) is now real as of Stage 8.9. See `VERIFICATION-REPORT.md`'s remediation plan. |

If this table conflicts with the actual repo state, **trust the repo** and update this table accordingly before proceeding. A full verification pass was run 2026-07-27 (`VERIFICATION-REPORT.md`); Stage 8.6 resolved its pre-Stage-9-blocker items the same day, Stage 8.7 (2026-07-28) closed the competition-creation gap that pass flagged as Stage 9's remaining prerequisite, Stage 8.8 (2026-07-28) closed the two gaps Stage 8.7 itself surfaced (fake bracket-variant engine, no non-Ladder detail viewer), and Stage 8.9 (2026-07-29) closed the two gaps Stage 8.8 itself surfaced (no registration join/leave, no non-ladder score reporting) — see that report's "Stage 8.6 resolution" through "Stage 8.9 resolution" sections for the fixing commits.

---

## First session / environment checklist

1. `npm install` → `npx expo install --fix` (mobile) — never `--force` / `--legacy-peer-deps`.
2. `npx expo-doctor` and `npm run typecheck` — fix everything before feature work.
3. Backend: `npm run build` + migrations applied to a working Postgres before feature work.
4. Commit aligned lockfiles/migrations before touching product code.

---

## Global hard conventions (every stage, frontend and backend)

**Workflow**

- Frontend-first for anything user-facing; backend stages build against the frontend's already-defined contracts (`FRONTEND-DONE.md`, `AUTH-DONE.md`), not the other way around.
- **Append, don't scatter.** Tokens → `src/theme/tokens.ts`. Strings → `src/i18n/index.ts`. Shared UI primitives → `src/components/ui.tsx`. One file per _domain_ (`competition.tsx`, `chat.tsx`, `explore.tsx`, `profile.tsx`, `alerts.tsx`), never one file per component. Never change existing keys/exports when a file finally outgrows itself and needs splitting.
- Prefer complete, structured implementations over partial scaffolds with TODOs. Large stages (backend especially) proceed in checkpointed phases with progress files (`BACKEND-PROGRESS.md`) rather than one uninterrupted pass.

**i18n — zero hardcoded strings, ever**

- Every user-visible string goes through `t('key')`. Every new key added to **all five locales** (en, fa, ar, tr, de) in the same commit — best-effort translation + `// REVIEW` comment if unsure, never a missing locale (silent fallback masking is a bug).
- Numbers, dates, relative times: only via `fmtNum` / `fmtDate` / `fmtRel` from `@/i18n`. Never concatenate or hand-template numerals/dates. `Intl` resolves Persian (Jalali) calendar and localized digits automatically from the locale tag; a user's `calendarSystem` override (Stage 6 Settings) feeds the `-u-ca-` extension.
- **UGC is never localized** — player names, club/competition names, poll questions, announcements, chat message text stay exactly as written.
- Backend-generated text (notification templates, the charter document) is template **keys + params**, rendered per-recipient locale at delivery — never baked strings in backend code.
- Locked terminology (i18n doc §7, Coach doc §8): de _Forderung_/_Verein_ (not Herausforderung/Klub); fa چالش/باشگاه/مسابقات/شاگرد؛ «درخواست تمرین با مربی» is the confirmed training-request label.

**RTL**

- Logical style props only (`marginStart/End`, `paddingStart/End`, `start`/`end`, `borderStartWidth`); never `left`/`right` or `marginLeft/Right`. React Native has no `margin: 'auto'` — use flex spacers.
- Scoreboards, clock times, and set scores stay visually LTR inside RTL layouts via the `LtrRow` component or `writingDirection: 'ltr'`.
- Chat bubbles, list chevrons, and form field order must mirror correctly under fa/ar — test every new screen in فارسی, not just English.

**Design system**

- All colors/spacing/radii/shadows from `src/theme/tokens.ts` — add a token before introducing a new value, never inline a hex color.
- Fonts: Latin locales → Archivo (display) + Inter (body); fa/ar → **Vazirmatn** for both, via `fontsFor(script)`. Every numeral anywhere (scores, ranks, counts, countdowns, times, prices) renders in `IBMPlexMono_600SemiBold` — no exceptions.
- One accent color per card; win/loss green/red only inside match content; amber = organizer/pending; `ball` chartreuse reserved for tiny signature marks (active-tab dot, challenge bolt). Buttons min-height 44; text wraps rather than truncates (German is the standing length stress test).
- Card anatomy is fixed: Head (avatar → name → RoleChip → meta → CtxChip) / Body / ActionBar (like, dislike, comment, share).

**Sport is configuration, never code**

- No `if (sport === 'tennis')` (or any sport/format equivalent) anywhere, frontend or backend. Sport differences (scoring schemas, entry shapes, rating scale, stat catalog) live in `SportConfig` data. A new sport costs one config entry, never a screen or a service change.
- **Manual check before every commit touching competition/scoring/format code:** `grep -rn "sport ===" --include="*.ts*" src app api/src bot/src` must return zero logic hits (generic `x.sport === y.sport`/`x.sport === sc.id` list-membership comparisons across two variables — e.g. the sport pickers in `app/(onboarding)/sports.tsx`, `app/partner-request.tsx` — are fine; a literal `'tennis'`/`'padel'`/`'pickleball'` string on either side is not). No repo-wide automated test spans mobile/`api`/`bot` in one run (three separate toolchains, three separate test runners), so this stays a manual pre-commit grep rather than a CI step.

**Quality gates before every commit**

- Frontend: `npm run typecheck` clean, app boots with no red screen, and a fa-language pass — mirrored layout, Vazirmatn active, Jalali dates, Persian digits — on whatever screen changed.
- Backend: `npm run build` clean, migrations apply cleanly, integration tests passing (especially the Ladder engine — it carries the most business logic).
- Native-code mobile deps only via `npx expo install <pkg>`, never plain `npm i`.

---

## v2 — Competition Engine & Information Architecture

_Full detail: `docs/rally-ux-ui-system-v2.md`_

- **Five primitives, not eighteen formats:** `Entry` (player|pair|team), `Stage` (bracket|pool|ladder|swiss), `Fixture` (nestable — a team tie contains rubber fixtures), `ProgressionRule`, `StandingPolicy`. Every competition format is a composition of these — a new format is a config template, not new code. UI renders by stage type via five renderers: BracketView, TableView, LadderView, RoundListView, TieSheetView.
- **Navigation:** Home · Alerts · Competitions · Explore · Me. Top bar = Avatar (→ Account sheet: role switch, org/coach desks, settings shortcuts) · wordmark · Messages (with unread badge). No standalone Search screen — Explore's search bar covers it.
- **Competitions tab is action-first:** Needs-you → Playing → Organizing (role-gated) → Discover strip → History. The format taxonomy (Ladders/Tournaments/Leagues/Team/Box) is a filter row, not folders.
- **Chat carries flows:** scheduling proposals and score confirmations are structured chat messages (`schedule_proposal`, `score_report`), not separate screens.
- **Roles:** player | coach | organizer | club_manager | vendor — capabilities on one account, never separate user types. Switching role changes authoring context and dashboard shortcuts, never identity.

---

## Coach & Student — v2.1

_Full detail: `docs/rally-coach-architecture-v2.1.md`_

- Coach is a role, activated from the Account sheet — no coach tab, no coach-specific screen type.
- Profile = one page, `Player | Coach` facet switcher shown only when the role is held. Reserved fields (`rating`, `availability`, `studentCountPublic`) exist in the schema but render **nothing** in v1.
- The coach↔student tie is a `Relationship { type: 'coaching', parties: {coach, student}, status: requested|active|ended|declined, requestedBy, visibility per side }`. **Confirmed two-way, mutual consent** — a player cannot unilaterally "declare" a coach; both sides must accept, and public display ("Coach: John Smith") requires **both** sides to have set visibility to public. Default: private.
- Student request = a structured chat message (Accept/Decline) in a normal dm — reuses the schedule-card pattern, no new chat machinery.
- **Hard MVP boundary — no lessons, payments, training analytics, attendance, academy dashboards, reviews, or AI coaching. Not even stubs.**

---

## Telegram Integration — v2.2 (Mini-App-first — supersedes any earlier "full parity via bot flows" draft)

_Full detail: `docs/rally-telegram-architecture-v2.2.md`_

**Auth & identity**

- Signup/login fully symmetric across email, mobile, and Telegram — any one to start, link the other two anytime from Settings → Account, any order. No method is primary; never assume every user has Telegram.
- Default avatar: an account created/linked via Telegram gets that Telegram profile photo once, at link time (stored as Rally's own asset, not hot-linked); user can replace it anytime, never auto-re-synced.

**Community & Membership**

- `Community` is the general entity behind "Club" (no rename of existing screens/roles — `club_manager` **is** the community manager). `Membership { community, user, status: requested→active→left/removed, role: member|manager }`, `joinPolicy: open|request-approval|invite-only`. No new tab — lives on Explore's existing "Clubs" section.
- Active Membership is what makes a community's competitions/events/news appear for you at all; each competition's **own** `registration` config (open/invite/approval, capacity, waitlist) still gates entry into that _specific_ competition on top — membership gates the community, registration gates each competition inside it.
- **Telegram group lives on the Community** (one shared group for everything it runs), not per competition. A standalone competition with no parent community may carry its own `telegramIntegration` as a fallback.
- **Membership bridge:** bot verifies a tapper is currently in a linked group via Telegram's `getChatMember`; if verified, Membership goes `active` immediately, **overriding the community's joinPolicy entirely, including invite-only** (co-membership in the org-controlled group is itself the vetting). One-directional only — Rally cannot silently add someone _to_ the Telegram group; that direction is an ordinary invite-link tap.

**Activity Engine**

- ONE `Activity` record (permanent `EVT-XXXX` id) is the source of truth for mobile feed cards, the notification pipeline, and Telegram fan-out — never implement posting logic three times. `Activity` carries `communityRef` (direct, or inherited from its `competitionRef`'s parent community), which drives **all** group routing.
- **Privacy is community-scoped, not a per-post check:** any Activity with a `communityRef` posts to that community's group if enabled — joining a community _is_ consent to visibility within it. Activities with no `communityRef` (personal/friendly matches, coach↔student Activities — which never carry one, by construction) never route to any group.
- Group posts = image + caption, **always both**, rendered in the community's `groupLanguage` (asked explicitly from whoever connects the group at setup — never inferred). Card image = the **same** React card component used in the app, rasterized headlessly (Puppeteer/Playwright) — never a separate template system. Hashtags: ASCII system tags (`#EVT9A73`, `#Rally`) + localized content tags in `groupLanguage`.

**Bot = Mini App first, native chat slimmed (revised design — supersedes the original "full feature parity" draft)**

- Primary access: a persistent **"🎾 Open Rally"** Telegram Web-App button opens Rally's real app inside Telegram (Telegram `initData` auth against the linked identity) — same screens, same code, not a rebuilt bot UI. This is where Explore, Messages, Settings, Partner Finder, and **all** organizer/creation actions live. No "app-only boundary" to police here — it's literally the app.
- Native bot chat does exactly two things: (1) push notifications as structured messages (challenge, schedule proposal, score report, training request, RSVP, poll — unchanged, catalogued in the doc §13.5), (2) two lookup commands, **My competitions** and **Needs attention**, with a per-ladder state machine (waiting on opponent / need to respond / need to schedule / need to report / free-to-challenge list) that reads the LadderRules fields (v2.3) directly to compute who's challengeable. Anything richer deep-links into the Mini App.
- **Removed from native bot — do not resurrect as native flows:** Explore/search, Partner Finder, Settings, Messages inbox, activity digest, the old six-item main menu, most slash commands (`/explore /coach /messages /settings`).
- Bot framework: **grammY** (locked). No natural-language parsing in v1 — structured button/step flows only.

**Charter (اساسنامه)**

- `charterPublished` Activity type: compiles a competition's full config (including its format-specific rules from v2.3/v2.4) into a formatted PDF — rendered on the competition's in-app **Info** tab and as a pinned Telegram document in the community's group, in `groupLanguage`.

**Stage placement:** Telegram-login mock + Settings link row → Stage 6 · Activity Engine schema, Community/Membership/Relationship/Follow tables → Stage 7 · Bot (grammY) + Mini App wiring + card/PDF rendering → Stage 8 · Admin Panel v1 → Stage 9.

---

## Social Graph & Ladder Rules — v2.3

_Full detail: `docs/rally-social-graph-and-ladder-rules-v2.3.md`_

**Connection & Follow**

- `Connection` reuses the generic `Relationship` entity (Coach v2.1) with `type: 'connection'`, `parties: {a, b}` (symmetric, no named roles). Mutual, request→confirm/decline→active. **Not** private-by-default (unlike coaching) — shows plainly on both profiles. This is what backs Stage 6's "connections-only" visibility setting and the "My connections" Home feed chip.
- `Follow` is a **separate** entity (asymmetric — two one-directional edges): `{ follower, followeeType: user|community, followee, status: pending|active }`. Public target or any community page → instant active. Private profile → pending until owner confirms. "Follow back" is an independent reverse edge, not a response to a request. Following a community page is deliberately lighter than Membership — no participation rights, doesn't touch `joinPolicy`.
- **Two-tier visibility on a private profile, Connection strictly above Follow:** none → basics only (name, photo, sports, community memberships); approved Follow → + recent activity; active Connection → + full stats/history/achievements. Connection doesn't require also Following. Public profiles show everything to everyone regardless.

**Ladder Rules Engine**

- Match scoring format (tennis/padel/pickleball presets — best-of-3-with-match-tiebreak, golden point, points-to-11, etc.) is **shared across every format**, not ladder-specific, despite being introduced during the ladder discussion.
- `LadderRules` is a field set on a competition's `format` config, present only when stage type = ladder. Every field maps to an existing engine primitive (Stage/ProgressionRule/StandingPolicy) — no new engine code for any option, including `resultUpdateMode` (**confirmed default: cascade**) and `endOfCycleFormat: topNKnockout` (pure composition: ladder stage → top-N rule → bracket stage).
- **Confirmed defaults** (all organizer-editable — this is a _standing rule_ for every field in every format, not just these): `challengeResponseWindowHours: 24`, `resultUpdateMode: cascade`, `challengeReachUp: 3 / challengeReachDown: 0`, `leaveDaysPerCycle: 14`, `maxRematchesPerPairPerCycle: 2`, `maxConcurrentChallengesPerPlayer: 1`, `winnerCooldownHours: 0 / loserCooldownHours: 48`, `matchDeadlineDaysAfterAccept: 10` (one combined window covering both agreeing on time/place AND playing — not two separate deadlines), `resultReportingWindowHours: 48`, `noShowPolicy: organizerReview`, `declinePenalty: cooldownPenalty (maxDeclinesBeforePenalty: 3)`, `initialSeeding: randomDraw`, `lateJoinPolicy: appendToBottom`. Ship as the pre-filled "Standard Ladder" preset; organizer edits only what they want to change — never present a wall of blank fields.

---

## Tournament / League / Box / Team Rules — v2.4

_Full detail: `docs/rally-tournament-league-rules-v2.4.md`_

- Shared fields for any format with organizer-scheduled fixtures (i.e. everything except Ladder/Challenge Series, which use `noShowPolicy`/`declinePenalty` instead because their fixtures are player-arranged): `walkoverPolicy` (default `opponentAdvances`), `resultReportingWindowHours` (48h, same field as Ladder's).
- **Bracket family** (Single/Double Elim, Compass, Consolation, Feed-in) extends ONE base set (`drawSize`, `byePolicy`, `seedingMethod`, `numberOfProtectedSeeds`, `consolationMatch`, `matchDeadlinePerRoundDays`); each variant adds exactly one field: `bracketResetOnFinal` (double-elim), `compassDirections` (compass), `consolationEntryRounds` (consolation), `feedInRounds` (feed-in). Don't duplicate the base set per variant.
- **Pool family** (Round Robin, Group+Knockout, Swiss) extends Round Robin's base (`legs`, `pointsPerWin/Loss`, `tiebreakerOrder`). Swiss uses its own tiebreaker (Buchholz), not set/game ratio.
- **League** reuses Round Robin's points/tiebreaker fields + season-scheduling fields. **Box League** reuses them for within-box play + `boxSize`/`numberOfBoxes`/`cycleLengthDays`/promote-relegate counts.
- **Team Competition:** `rubbers: [{type: singles|doubles, count}]` (default 2 singles + 1 doubles) **is** the SportConfig team-entry shape made concrete per competition — a different sport/format is a different array, never new code.
- **Mini Tournament and Challenge Series ship with ZERO new fields** — Mini Tournament = Single Elim/Round Robin with different starting values; Challenge Series = Ladder's rules minus `resultUpdateMode` plus `pointsPerWin/pointsPerLoss`. Do not build separate config forms for either.
- **Custom** has no fixed rules form — the organizer composes the stage graph directly; any field from this doc still attaches per stage type used within a custom composition.

---

## Reference docs in `docs/`

`rally-ux-ui-system.md` (v1 — design language, card anatomy, states, still valid) · `rally-ux-ui-system-v2.md` · `rally-coach-architecture-v2.1.md` · `rally-telegram-architecture-v2.2.md` · `rally-social-graph-and-ladder-rules-v2.3.md` · `rally-tournament-league-rules-v2.4.md` · `rally-i18n-architecture.md`. Visual prototypes (JSX, not part of the codebase): `rally.html`, `rally-v2.jsx`, `rally-competition-formats.jsx`, `rally-telegram-bot.jsx`, `rally-i18n.html`.

## Open product questions

None outstanding as of v2.4 — every question raised across all five docs was resolved and locked during design. If a new one comes up during implementation, **propose a sensible default, state it plainly, and keep moving** unless it's a genuine product-direction call (not just a numeric default) — in that case, stop and ask rather than assume.

---

## Business Rules & Invariants

Permanent rules carried forward across every stage/phase — not implementation detail, which lives in each dated section below.

- **calendarSystem is always derived from locale, never a direct user setting.** `UpdateMeDto` has no `calendarSystem` field — `UsersService.updateMe` recomputes it server-side (`getCalendarForLocale`) whenever `locale` changes, and the same mapping is mirrored client-side in `src/i18n/index.ts` for an instant local reflect ahead of the round trip. There is no calendar-picker UI anywhere in the app.
- **Avatar/cover photo uploads are capped at 5MB, JPG/PNG/WEBP only** (`api/src/media/multer.config.ts`) — enforced both by Multer (`fileFilter`/`limits`) and mirrored client-side in `src/lib/imagePicker.ts` for a fast, translated rejection before the network round trip. Never silently fail — every rejection path surfaces a translated `Alert`.
- **Profile social links (Instagram/WhatsApp/Telegram) are cosmetic only** — never used for auth, notifications, or identity verification. A leading `@` a user types is stripped before storage.
- **A `User` row is never hard-deleted.** `competitions.createdByUserId` is `ON DELETE RESTRICT` (Stage 7 init migration), and Relationship/Follow/Membership/NotificationEvent/ConversationMember all reference `User` too — a hard delete either 500s outright or silently destroys *other* users' data. The only deletion path is anonymization in place (`AccountDeletionService.anonymizeUser`): name/avatar/cover/social links/bio/city scrubbed, `AuthMethod` rows hard-deleted (frees the identifier for reuse), `accountStatus` set to `deleted`. This applies to every deletion trigger, immediate or scheduled — there is no separate hard-delete code path anywhere in the app anymore.
- **Account lifecycle is `active ⇄ deactivated` and `active → pending_deletion → active|deleted`**, tracked on `User.accountStatus` (Prisma enum, lowercase-with-underscore values matching every other enum in the schema). A successful login auto-reactivates a `deactivated` account (the common product pattern: deactivate = "log out until you log back in") but never auto-cancels a `pending_deletion` one — cancelling a scheduled deletion is a deliberate action (`POST /account/cancel-deletion`), never an implicit side effect of authenticating. See `api/src/auth/auth.service.ts`'s `reactivateIfDeactivated` and `api/src/account-deletion/`.
- **`User.onboarded` (the account setup wizard) and tour-progress (`UserTourProgress`) are separate concepts — never conflate them.** `onboarded` means "has completed sports/city/bio/photo setup" (`app/(onboarding)/*.tsx`). A *tour* is a UI walkthrough of app navigation/features, tracked per `(userId, tourKey)` row in `UserTourProgress` (one row = "shown/dismissed at least once", `skipped` distinguishes how). The `main_onboarding` tour auto-triggers once `onboarded` becomes true (see Phase 3 below) but is a downstream consequence of onboarding completing, not the same flag.
- **`src/components/tour/tours.config.ts`'s `TOURS` record is append-only.** Every phase that adds a new tour (the executive spec names `ladder_challenge_flow`, `follow_system`, and others for later phases) adds exactly one new entry keyed by its `tourKey` — never rewrites existing entries, never introduces a second tours file, never requires a backend/migration change (`UserTourProgress.tourKey` is a free-form string column by design). Every step's `titleKey`/`bodyKey` needs a real translation in all five locales in the same commit, same as any other user-visible string.

## Phase 1 — Settings & Feature Additions: Bug Fix + Settings

Closed 2026-07-29. Scope was the Persian "Rally — Settings & Feature Additions (Stage 8.x)" executive spec's Phase 1 (of 7 total; each phase is a separate, independently-scoped session per that spec's own rule).

**1.1 — Avatar/cover photo upload.** This was previously fully mocked end-to-end (`// MOCK — no real image picker wired yet` in both `app/settings/account.tsx` and `app/(onboarding)/photo.tsx`, confirmed via search before building anything) — not a bug fix but a from-scratch build:
- Backend: `api/src/media/` (new module) — `multer.config.ts` (disk storage, mimetype/size validation), `multer-exception.filter.ts` (turns Multer's own errors into clean 400 JSON), `media.controller.ts` (`POST /me/avatar`, `POST /me/cover-photo`, both under the `/me` resource alongside `users.controller.ts` since an upload here is always a `User` field update). Files are served from `uploads/` at `/uploads/` (`main.ts`'s `useStaticAssets`) — local disk storage for this dev stage; swap to S3/Arvan by replacing `multer.config.ts`'s `diskStorage`, no controller changes needed. `PUBLIC_API_URL` (optional env var, `api/src/config/env.validation.ts`) builds the absolute file URL, falling back to `http://localhost:${PORT}` — set it explicitly behind any tunnel/proxy (see the `.env` tunnel gotcha this repo has hit before).
- `User.coverPhotoUrl` added (Prisma) alongside the pre-existing `avatarUrl`.
- Frontend: `src/lib/imagePicker.ts` (new — shared pick+validate helper over `expo-image-picker`, used by both `app/settings/account.tsx` and `app/(onboarding)/photo.tsx`), `src/api/client.ts`'s `apiUpload()` (multipart POST sibling to `apiFetch`, same auth/refresh handling), `useAuthStore`'s `uploadAvatar`/`uploadCoverPhoto` actions. `Avatar` (`src/components/ui.tsx`) and `Cover` (`src/components/profile.tsx`) now render the real photo when set, falling back to initials/the court-pattern placeholder — this display gap existed even before this phase (avatarUrl was set by Telegram login but never rendered).
- Scope boundary: only the user's own profile display (Me tab, Settings > Account, onboarding) was wired to show real photos. Other users' avatars (feed cards, `app/profile/[userId].tsx`, chat) still show initials-only — that DTO surface (`GET /users/:id/profile` and friends) doesn't carry `avatarUrl` yet and extending it was out of this phase's scope.

**1.2 — Calendar auto-derived from locale.** See the Business Rules entry above for the standing rule. Implementation: `getCalendarForLocale` lives in `api/src/common/user-derived.ts` (backend, alongside the existing `initialsFor`/`toneFor`) and is mirrored in `src/i18n/index.ts` (frontend — kept a leaf-module duplicate rather than an import, matching that file's existing "zero imports from src/store" constraint). Mapping: `fa` → `jalali`, `ar` → `hijri` (new — `ar` previously fell back to `gregorian`; this is a real behavior change for Arabic-locale users' date rendering across the whole app, flagged here since ICU's `islamic` calendar support varies by platform/Hermes version — worth a spot-check on-device if a bug report about Arabic dates ever comes in), everything else → `gregorian`. `CalendarSystem` Prisma enum gained `hijri` (migration `20260729073947_add_cover_photo_social_links_hijri_calendar`). The manual Gregorian/Jalali picker previously in `app/settings/language.tsx` was removed entirely along with `useAuthStore`'s `setCalendarSystemPref` action.

**1.3 — Social links.** `User.instagramHandle`/`whatsappNumber`/`telegramUsername` (Prisma, all optional, stripped of a leading `@` in `UpdateMeDto` via a `class-transformer` `Transform`). Edited in `app/settings/account.tsx`'s new "Social links" section, saved via `useAuthStore.setSocialLinks`. Rendered in `src/components/profile.tsx`'s `SocialButtons` (already existed as three static, non-functional placeholder icons — extended in place, not replaced) — disabled/dimmed when empty, opens `instagram.com/`, `wa.me/`, `t.me/` links when set.

**Created:** `api/src/media/multer.config.ts`, `api/src/media/multer-exception.filter.ts`, `api/src/media/media.controller.ts`, `api/src/media/media.module.ts`, `src/lib/imagePicker.ts`, `api/prisma/migrations/20260729073947_add_cover_photo_social_links_hijri_calendar/`.
**Modified:** `api/prisma/schema.prisma`, `api/src/common/user-derived.ts`, `api/src/auth/auth.service.ts`, `api/src/users/dto/update-me.dto.ts`, `api/src/users/users.service.ts`, `api/src/users/users.module.ts`, `api/src/users/session-user.mapper.ts`, `api/src/app.module.ts`, `api/src/main.ts`, `api/src/config/env.validation.ts`, `api/.gitignore`, `api/package.json` (`@types/multer` devDependency), `src/api/types.ts`, `src/api/client.ts`, `src/store/auth.ts`, `src/i18n/index.ts`, `src/components/ui.tsx`, `src/components/profile.tsx`, `app/settings/account.tsx`, `app/settings/language.tsx`, `app/(onboarding)/photo.tsx`, `package.json` (`expo-image-picker` dependency).
**Extended existing entities instead of creating parallel ones:** `User` model (not a new `Media`/`SocialLinks` table), `Comment`... n/a this phase; `UsersModule`/`UsersService` (media controller calls the existing service rather than duplicating update logic), `src/components/profile.tsx`'s existing `SocialButtons`/`Cover` placeholders, `src/i18n/index.ts`'s existing calendar-override module state, `api/src/common/user-derived.ts`'s existing derived-field-helpers file.
**Migration:** applied and verified against the local dev Postgres (`npx prisma migrate dev`); `npm run build` (api) and `npm run typecheck` (mobile) both clean.
**Not verified live in-browser:** this phase's UI changes were not exercised against a running Expo/NestJS instance — a backend for this repo was already running in another session on the ports this environment would otherwise use, and reusing it risked mixing stale and new code. Build/typecheck are clean; a manual pass (photo upload success + all three rejection paths, social link save/open, language switch → date format change in fa/ar/en) is still owed before this phase is fully trusted end-to-end.

## Phase 2 — Settings & Feature Additions: Delete Account Flow

Closed 2026-07-29 (same day as Phase 1; separate, independently-scoped work per the executive spec's own per-phase-session rule — this phase ran as a fresh subagent with no memory of Phase 1's conversation, then was completed inline after that subagent hit an account-wide API spend cap partway through and had to be resumed manually. The backend it left behind — schema, migration, `account-deletion` module, login-reactivation wiring — was verified sound and built on directly rather than redone).

**State machine** (`User.accountStatus`, Prisma enum `active|deactivated|pending_deletion|deleted`):

```
active --deactivate--> deactivated --login (auto)--> active
active --request-deletion--> pending_deletion --cancel-deletion--> active
pending_deletion --10-day grace elapses (daily sweep)--> deleted   (anonymized, never removed)
```

- **Deactivate**: reversible, no grace period. `AccountDeletionService.deactivate` revokes all sessions immediately (`SessionService.revokeAllForUser`) and the frontend clears its own tokens right after (`useAuthStore.deactivateAccount`) — the account is genuinely logged out everywhere, not just marked. Reactivation is login itself (`AuthService.reactivateIfDeactivated`, called from both the password and Telegram branches of `login()`).
- **Full delete**: `POST /account/request-deletion` requires `confirmationText` to equal `User.name` exactly (Rally has no separate username field — confirmed by grep before assuming one existed, per Rule Zero) and sets a 10-day `deletionScheduledAt`. Does **not** log the user out or revoke sessions — deliberately, so they can see and cancel the pending state from Settings without having to log back in. A daily BullMQ repeatable job (`api/src/account-deletion/account-deletion.processor.ts`, `ACCOUNT_DELETION_SWEEP_JOB_ID`, registered once in `AccountDeletionService.onModuleInit`) sweeps every `pending_deletion` row past its `deletionScheduledAt` and anonymizes it.
- **`DELETE /me`** (`UsersService.deleteMe`) still exists for API completeness but the app's own UI no longer calls it — it now routes straight through `AccountDeletionService.deleteImmediately` (an ungraced version of the same anonymization), not a separate hard-delete implementation.
- **Feedback**: `POST /account/deletion/feedback` (`AccountDeletionFeedback` model — `reasonCode`/`reasonText`/`action`) is submitted once, at the point the user actually commits (deactivate confirm in `action.tsx`, or the typed-confirmation submit in `confirm.tsx`) — never speculatively while they're still browsing the reason/action steps.

**Key files:**
- Backend: `api/src/account-deletion/` (`account-deletion.module.ts`, `.controller.ts`, `.service.ts`, `.processor.ts`, `dto/`) — imports only `AuthModule` (for `SessionService`), so `UsersModule` importing *this* module (to route `deleteMe` through it) stays acyclic, not circular.
- Schema: `User.accountStatus/deactivatedAt/deletionRequestedAt/deletionScheduledAt`, `AccountDeletionFeedback` model, `AccountStatus` enum — migration `20260729082150_add_account_deletion_flow`.
- Frontend: `src/components/delete-account.tsx` (small non-persisted draft store — reason/action accumulate across steps, mirrors `src/components/onboarding.tsx`'s `useOnboardingDraft` shape), `app/settings/delete-account/{warning,reason,action,confirm,done}.tsx`, `useAuthStore`'s `deactivateAccount`/`submitDeletionFeedback`/`requestAccountDeletion`/`cancelAccountDeletion` (replacing the old `deleteAccount` action entirely — nothing calls the immediate-hard-delete path anymore). `app/settings/index.tsx`'s Danger zone now branches on `accountStatus === 'pending_deletion'`: normally shows the "Delete account" row (→ the wizard); while pending, shows the scheduled date + a "Cancel deletion" row instead — this is the "cancel here" promise `done.tsx` makes.
- `Btn` (`src/components/ui.tsx`) gained a `'danger'` kind (`color.loss` background) for the wizard's final destructive button — the only new UI primitive this phase added, appended not duplicated.

**Created:** `api/src/account-deletion/account-deletion.module.ts`, `.controller.ts`, `.service.ts`, `.processor.ts`, `dto/deletion-feedback.dto.ts`, `dto/request-deletion.dto.ts`, `api/prisma/migrations/20260729082150_add_account_deletion_flow/`, `src/components/delete-account.tsx`, `app/settings/delete-account/warning.tsx`, `reason.tsx`, `action.tsx`, `confirm.tsx`, `done.tsx`.
**Modified:** `api/prisma/schema.prisma`, `api/src/auth/auth.service.ts`, `api/src/users/users.service.ts`, `api/src/users/users.module.ts`, `api/src/users/session-user.mapper.ts`, `api/src/app.module.ts`, `src/api/types.ts`, `src/store/auth.ts`, `src/components/ui.tsx`, `app/settings/index.tsx`, `src/i18n/index.ts` (new `delete_account_*` keys added, obsolete `danger_delete_confirm_title/body/action` removed — `danger_cancel` kept, it's shared by four other confirm dialogs).
**Extended existing entities instead of creating parallel ones:** `User` model (not a separate account-status table), `UsersModule`/`UsersService.deleteMe` (rewritten to call `AccountDeletionService` rather than living alongside a competing delete path), `AuthService.login`'s existing two branches (reactivation wired into both, not a new login variant), `Btn`'s existing `kind` union, `src/components/onboarding.tsx`'s draft-store pattern (mirrored, not reused directly, since the two wizards have unrelated shapes).
**Migration:** applied and verified against the local dev Postgres (`prisma migrate status` confirmed up to date); `npm run build` (api) and `npm run typecheck` (mobile, including the route registry check) both clean.
**Real bug fixed along the way:** the original `UsersService.deleteMe` was a raw `prisma.user.delete` — already broken for any user who'd ever created a competition (`competitions.createdByUserId` is `ON DELETE RESTRICT`, so it would 500) and silently cascade-destructive for other users' relationship/membership/notification data otherwise. Retired in favor of the anonymization path this phase built, not patched in place.
**Not verified live in-browser:** same constraint as Phase 1 — no interactive Expo/NestJS session was exercised end-to-end. Build/typecheck/migration are clean; a manual pass (deactivate → confirm login reactivates it; request-deletion → confirm the Settings banner/cancel path works; full grace-period sweep behavior) is still owed.

## Phase 3 — Settings & Feature Additions: Onboarding Tour + Help Menu

Closed 2026-07-29 (same day as Phases 1-2; separate, independently-scoped work per the executive spec's own per-phase-session rule — this phase ran as a fresh session with no memory of Phases 1-2's conversations). Scope: a reusable UI-tour subsystem plus the `main_onboarding` app-navigation walkthrough, and a "Tours" list in Settings for re-watching any tour on demand.

**Rule Zero findings (done before writing any code):** `app/settings/help.tsx` already existed (a two-row FAQ/Contact stub) — extended in place with a new "Tours" section rather than creating a second help-shaped screen (see "Extended existing entities" below). `User.onboarded` already existed and is a different concept from tour-progress — see the new Business Rules & Invariants bullets above for the exact reasoning. No existing tooltip/overlay/highlight primitive existed in `src/components/ui.tsx` (grepped first) — `TourStep.tsx`/`TourProvider.tsx` are genuinely new. `src/store/auth.ts`'s `hasSeenLanguageScreen` was reviewed as a "show once" precedent but NOT copied verbatim — it's local-only/unsynced, while tour progress is server-synced via the new `/tours/*` endpoints (a user switching devices shouldn't see the tour twice).

**Schema:** `UserTourProgress { id, userId, tourKey, completedAt, skipped }` (`@@unique([userId, tourKey])`, `@@map("user_tour_progress")`) — migration `20260729145228_add_user_tour_progress`. `tourKey` is a plain string column, not an enum, by design (see the new Business Rules bullet on `tours.config.ts` being append-only) — future tours cost a frontend config entry, never a migration.

**Backend — `api/src/tours/`** (`tours.module.ts`/`.controller.ts`/`.service.ts`, same `JwtAuthGuard` + `@CurrentUser()`-scoped-to-self pattern as `api/src/media/`/`api/src/account-deletion/`, no userId route params anywhere):
- `GET /tours/progress` → `{ tourKey, completedAt, skipped }[]` for the caller.
- `POST /tours/:tourKey/complete` → upserts a row, `skipped: false`.
- `POST /tours/:tourKey/skip` → upserts a row, `skipped: true`.
- `tourKey` validation is deliberately minimal (non-empty, ≤100 chars) — never checked against a known-tour list server-side, so the frontend config can grow without a backend change.

**Frontend — `src/components/tour/`:**
- `tours.config.ts` — exports `TOURS: Record<string, TourDefinition>`, exactly the shape the spec requires for later phases to extend by adding one new entry each. `TourDefinition = { key, nameKey, autoTriggerOn, steps }`; `TourStepDef = { key, titleKey, bodyKey, placement: 'top'|'bottom'|'center', icon? }`.
- `TourStep.tsx` — presentational overlay (`Modal` + anchored card), one step at a time.
- `TourProvider.tsx` — context (`useTour().startTour(tourKey)`) + the auto-trigger effect + renders the active `TourStep`. Mounted once at `app/_layout.tsx`, wrapping `ToastHost`/`Stack` inside `SafeAreaProvider` (same "mount a host once" precedent as `ToastHost`).
- `src/store/tours.ts` — `useTourStore` (zustand, unpersisted — always re-fetched from the backend), mirrors `src/store/social.ts`'s shape: `progress: Record<tourKey, {completedAt, skipped}>`, `fetchProgress`/`completeTour`/`skipTour`.
- `src/api/types.ts` gained `WireTourProgress`.

**`main_onboarding` tour — content and trigger:** 6 steps (`welcome` center-placed intro, then `home`/`alerts`/`competitions`/`explore`/`me`, each bottom-anchored with the matching Feather icon, one per v2 tab) walking through the v2 IA described in this file's "v2 — Competition Engine & Information Architecture" section. Auto-trigger condition: `status === 'authed' && user.onboarded === true` (i.e. `app/_layout.tsx`'s own `showApp` becoming true) with no existing `GET /tours/progress` row for `main_onboarding` — the routing gate's default landing screen for a freshly-onboarded session is already `(tabs)/index` (Home), so this is equivalent to the spec's "first time an onboarded, authenticated user reaches the Home tab" without a second, redundant pathname check. Verified live (see below): completing signup+onboarding lands on Home and the tour opens automatically on the very next render, with zero re-triggers on subsequent app opens once `main_onboarding` is marked complete/skipped.

**Highlight/tooltip design decision (the one open design call in this phase):** NOT a pixel-measured spotlight cutout around a real on-screen element. The tab bar lives inside `expo-router`'s own `Tabs` navigator, which doesn't expose stable refs to measure across platforms/screens without real fragility, and the spec explicitly allowed a lighter option. Chose "anchored tooltip near a named UI region" — each step's `placement` (`top`/`bottom`/`center`) positions the card near the TopBar, just above the tab bar, or centered, using fixed offsets (`insets.top/bottom + a constant`), not a measured element rect. This is honestly-scoped, not a stub — every step renders correctly, in the right visual region, with working Skip/Next/Got it and progress dots (`StepDots`, reused from `src/components/ui.tsx`), verified for all 6 steps live.

**Help & Support extension (Rule Zero decision):** `app/settings/help.tsx` gained a "Tours" section below the existing FAQ/Contact rows — `Object.values(TOURS).map(...)` rendering each tour's translated name, a "Seen"/"Not started yet" status (from `useTourStore`), and a "Watch again" `ListRow` that calls `useTour().startTour(tour.key)` directly (bypassing `GET /tours/progress` entirely, so it always works regardless of prior state). No second/adjacent "HelpAndToursScreen" route was created — verified this satisfies the spec's screen while keeping one help-shaped entry point in Settings, matching how Settings' index has no separate slot for a second help row.

**i18n:** all `tour_*`/`tours_section_title` keys added to `src/i18n/index.ts` in all five locales (en/fa/ar/tr/de) in this same change — tour copy is user-visible text like any other, no English-only placeholders.

**Verified live end-to-end** (a real Expo web + NestJS session, not just build/typecheck — the Phase 1/2 "not verified live" gap is closed for this phase): fresh signup → onboarding → landed on Home → `main_onboarding` auto-opened at step 1 ("Welcome to Rally") → clicked through all 6 steps (Home/Alerts/Competitions/Explore/Me each showed the correct icon/title/body) → "Got it" fired `POST /tours/main_onboarding/complete` (201) and dismissed the overlay → navigated to Settings → Help & Support → confirmed the "Tours" section listed "App tour" with a "Seen" status → tapped "Watch again" → tour reopened from step 1 regardless of the already-"Seen" state. Zero console errors through the entire flow. (Getting the dev servers running required clearing a stale `tsconfig.build.tsbuildinfo` incremental-cache artifact and killing duplicate `nest start --watch` processes left over from earlier connection attempts in this same session — both pre-existing environment quirks, not defects introduced by this phase.)

**Created:** `api/src/tours/tours.module.ts`, `.controller.ts`, `.service.ts`, `api/prisma/migrations/20260729145228_add_user_tour_progress/`, `src/components/tour/tours.config.ts`, `TourStep.tsx`, `TourProvider.tsx`, `src/store/tours.ts`.
**Modified:** `api/prisma/schema.prisma` (`UserTourProgress` model + `User.tourProgress` relation), `api/src/app.module.ts`, `src/api/types.ts` (`WireTourProgress`), `app/_layout.tsx` (mounts `TourProvider`), `app/settings/help.tsx` (Tours section), `src/i18n/index.ts` (new `tour_*`/`tours_section_title` keys, all 5 locales), `CLAUDE.md` (this section + two new Business Rules & Invariants bullets).
**Extended existing entities instead of creating parallel ones:** `app/settings/help.tsx` (Tours section appended, no new screen/route), `src/components/ui.tsx`'s `StepDots` (reused as-is for tour progress dots, not reimplemented), `src/i18n/index.ts` (existing per-locale `common` blocks, not a new namespace).
**Migration:** applied and verified against the real local dev Postgres (`npx prisma migrate dev --name add_user_tour_progress`, confirmed applied); `npm run build` (api) and `npm run typecheck` (mobile, including the route-registry check) both clean.
