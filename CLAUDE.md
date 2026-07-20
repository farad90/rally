# CLAUDE.md — Rally (v2 architecture)

Rally is a global social + competitive platform for racket sports (tennis, padel, pickleball). This repo is the mobile app. **Architecture is v2 — Competition-Engine-centered.** Read `docs/rally-ux-ui-system-v2.md` (authoritative), `docs/rally-ux-ui-system.md` (v1 — still valid for design language, card anatomy, states), and `docs/rally-i18n-architecture.md`.

## Current state

- Expo SDK 54 · React Native 0.81 · React 19 · Expo Router v6 · TypeScript
- Stage 1 done: five-tab shell, design tokens, i18n (en/fa/ar/tr/de), language switcher
- Stage 2 done: Home feed, all 8 card types on mock data
- **Next: v2 migration, then Stage 3** (see roadmap)

## First session checklist

1. `npm install` → `npx expo install --fix` (never `--force` / `--legacy-peer-deps`)
2. `npx expo-doctor` and `npm run typecheck` — fix everything
3. Commit aligned lockfile before feature work

## v2 migration (do BEFORE Stage 3, one session)

1. Rename routes: `(tabs)/ladders.tsx` → `(tabs)/competitions.tsx`; `(tabs)/discover.tsx` → `(tabs)/explore.tsx`. Tab order: Home · Alerts · Competitions · Explore · Me.
2. i18n: add `tab_competitions`, `tab_explore` to ALL five locales (en/fa/ar/tr/de). fa: مسابقات / اکسپلور → use «مسابقات» and «کاوش». de: Wettbewerbe / Entdecken. tr: Yarışmalar / Keşfet. ar: المسابقات / استكشاف. Remove old keys only after nothing references them.
3. `TopBar` in `src/components/ui.tsx`: layout becomes **Avatar — wordmark — Messages**. Avatar button → Account-sheet stub (role switcher placeholder). Bell → `message-circle` icon with unread badge → `/messages` modal stub. Delete the scope pill (feed chips already cover scoping).
4. `feed.tsx`: replace the `LADDER` string constant with `const COMPETITION = { id: 'c1', name: 'Metro Singles Ladder', type: 'ladder' }` and reference `.name` — no visual change.

## Hard conventions (unchanged from v1 — do not violate)

- **Frontend-first.** Backend is Stage 6. All earlier stages run on mock data.
- **Append, don't scatter.** Tokens → `src/theme/tokens.ts`. Strings → `src/i18n/index.ts`. Shared primitives → `src/components/ui.tsx`. One file per domain (`competition.tsx`, `chat.tsx`), never per component. Never change existing keys/exports when splitting a grown file.
- **Zero hardcoded user-visible strings.** Everything via `t('key')`; every new key added to ALL FIVE locales in the same commit (best-effort translation + `// REVIEW` if unsure). Numbers/dates/relative times only via `fmtNum` / `fmtDate` / `fmtRel` from `@/i18n`.
- **UGC is never localized** (names of players, clubs, competitions; poll questions; announcements).
- **RTL:** logical props only (`marginStart/End`, `start`/`end`, `borderStartWidth`); never `left/right`; RN has no `margin:'auto'` (use flex spacers); scoreboards/times stay LTR via `LtrRow` / `writingDirection:'ltr'`.
- **Design system:** colors/spacing/radii only from tokens (add a token before using a new value). Latin: Archivo + Inter; fa/ar: Vazirmatn via `fontsFor(script)`. ALL numerals (scores, ranks, counts, countdowns, times) in `IBMPlexMono_600SemiBold`. One accent per card; win/loss colors only inside match content; amber = organizer/pending; `ball` chartreuse only for tiny signature marks. Buttons min-height 44, text wraps (German is the length stress test).
- Locked terminology (i18n doc §7): de *Forderung*/*Verein*; fa چالش/باشگاه/مسابقات.

## v2 architecture rules (new — read v2 doc §2 before Competition work)

- **Competition Engine primitives:** `Entry` (player|pair|team), `Stage` (bracket|pool|ladder|swiss), `Fixture` (nestable — team tie contains rubbers), `ProgressionRule`, `StandingPolicy`. Model ALL mock data in these shapes from Stage 3 onward (`src/types/engine.ts` — types only, one file).
- **Sport is configuration, not code.** No `if (sport === 'tennis')` branches anywhere. Sport differences live in a `SportConfig` object (scoring schemas, entry shapes, rating scale, stat catalog). A new sport must cost one config entry.
- **Format = composition.** New competition formats are stage-graph templates, not new screens. UI renders by stage type via five renderers: BracketView, TableView, LadderView, RoundListView, TieSheetView.
- **Chat carries flows.** Scheduling proposals and score confirmations are structured chat messages, not separate screens. Auto-provisioning rules per v2 doc §6.2.
- Competitions tab is **action-first**: Needs-you → Playing → Organizing (role-gated) → Discover strip → History; format taxonomy (Ladders/Tournaments/Leagues/Team/Box) is a filter row, not folders.

## Quality gates before every commit

- `npm run typecheck` clean; app boots with no red screen
- Switch to fa in Me: layout mirrors, Vazirmatn active, Jalali dates, Persian digits — any failure = the change is wrong
- Native-code deps only via `npx expo install <pkg>`

## Roadmap (v2)

- **Stage 3:** v2 migration (above) + Competitions tab (Needs-you/Playing/Organizing on mock engine-shaped data) + competition page shell with TableView + LadderView + BracketView (8-draw) + Alerts screen + Me profile. Domain files: `src/types/engine.ts`, `src/components/competition.tsx`, `src/components/alerts.tsx`, `src/components/profile.tsx`. `react-native-svg` via expo install for bracket lines + sparkline.
- **Stage 4:** Messages — inbox, dm, competition chat, structured schedule/score messages; full challenge→schedule→report→confirm flow through chat; Create (+) menu. Zustand for local state (`npx expo install zustand`). Domain file: `src/components/chat.tsx`.
- **Stage 5:** Explore — universal search over a local mock index + zero-state shelves + Partner Finder. Domain file: `src/components/explore.tsx`.
- **Stage 6:** Backend — NestJS + PostgreSQL + Redis/BullMQ (Arvan/Liara-friendly). Engine-shaped schema: `competitions, stages, entries, fixtures (self-referencing), results, standings, progression_rules, conversations, messages`; notifications stored as template-key + params events rendered per recipient locale (i18n doc §8).
- **Stage 7:** Organizer Desk v1 (registration queue, draw generation, score desk) + club pages.

## Open product questions — ASK, don't assume

Global per-sport Elo vs internal standings; division modeling; challenge-rule configurability; officials verification (v2 doc §13). If a task depends on one of these, stop and ask Farshid.
