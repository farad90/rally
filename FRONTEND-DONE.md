# FRONTEND-DONE.md — Stage 5 (Explore) complete

Stage 5 is the last frontend stage per CLAUDE.md. This note is the binding contract
for Stage 6 (Auth/Onboarding/Settings) and Stage 7 (backend) to build against.

## What shipped

1. **Universal search** — [src/components/explore.tsx](src/components/explore.tsx),
   wired into [app/(tabs)/explore.tsx](app/(tabs)/explore.tsx). Pinned search bar,
   debounced 300ms, sectioned results (Players · Coaches · Competitions · Clubs ·
   Events · Venues · Partner requests), per-section "see all" with sport/distance/level
   filters (+ languages for Coaches), no availability/rating filters (reserved per
   coach doc v2.1 §3). Matching via `toLocaleLowerCase(currentLocale().tag)` — verified
   against Persian-script queries. Recent searches (in-memory), clear button, directed
   empty state.
2. **Zero-state discovery shelves** — same file, exact order from the doc: Needs a
   partner → Open registration near you → Coaches near you (omitted entirely below 3
   in-radius coaches, never shown empty) → Mini tournaments this week → Suggested
   players & clubs. All reuse Stage 3 card primitives, no new anatomy.
3. **Partner Finder** — create flow at [app/partner-request.tsx](app/partner-request.tsx)
   (all-picker form, no free-text numerals), browse via search + zero-state shelf.
   Apply/accept mutate [src/store/chat.ts](src/store/chat.ts); acceptance
   auto-creates a group conversation + `calendarAdded` stub + a system-message line
   in the thread, reusing the existing structured-message pattern.
4. **Coach detail route** — [app/coach/[id].tsx](app/coach/[id].tsx). Renders
   `CoachProfile` with the reserved fields (`rating`, `availability`,
   `studentCountPublic`) present in the type but never rendered, per v2.1. "Contact"
   opens/reuses a plain dm via the new `Contact`/`registerContacts`/`findPerson`
   registry in `chat.ts` (avoids a circular import between `explore.tsx` and
   `chat.ts`).

Supporting infra: `SportId`/`SportConfig`/`CoachProfile`/`ClubSummary`/
`EventSummary`/`VenueSummary`/`PartnerRequest` added to
[src/types/engine.ts](src/types/engine.ts); `chat.ts` gained group conversations
(`memberIds`, optional `opponentId`), `system` message kind (`{key, params}`,
re-localizes on language switch), and the partner-request store slice.

## Deviations from the docs (Stage 6/7 must account for these)

- **No competition-detail route separate from the tab.** The v2 doc implies a
  dedicated competition detail screen; this build expands the Playing/Discover
  cards inline within the Competitions tab via the existing `LadderView` renderer
  instead of a new route. Works for ladder-stage competitions (the only stage type
  with mock data); bracket/pool/swiss renderers are still unbuilt.
- **Club-detail and other-player-profile routes were built** (added the day
  after this doc was originally written, each with a header comment citing
  the exact line it resolves — this doc just wasn't updated until the
  Stage 8.6 pass): [app/community/[id].tsx](app/community/[id].tsx) (Join
  button, member list, `Membership`-gated content per Telegram doc §2) and
  [app/profile/[userId].tsx](app/profile/[userId].tsx) (Follow/Connect
  buttons, the v2.3 §1.3 two-tier visibility rule). Neither has a
  Player|Coach facet switcher (`docs/rally-coach-architecture-v2.1.md`'s
  described pattern) — still just "Me" (single facet) and the dedicated
  coach-detail route for viewing a coach specifically.
- **Partner Finder acceptance is fully client-side/mock.** "Group conversation +
  calendar entry stub" means a local `Conversation` + a boolean flag — there is no
  real calendar integration and no backend notification fan-out.

## Stage 6 (Auth/Onboarding/Settings) — done

Language switcher relocated to Settings, not duplicated. `'me'` (the
hardcoded current-user id this doc asked Stage 6 to replace) was
replaced with the authenticated user's real id in the Stage 7.5 wiring
pass — `chat.ts`/`explore.tsx` use the real session id throughout. See
`AUTH-DONE.md` for the current auth surface.

## Stage 8.7 (Competition Creation Completion) — done 2026-07-28

Replaces the Stage 7.5 defaults-only creation screen. [app/competition/new.tsx](app/competition/new.tsx)
is now a 5-step wizard: format tile picker (all 15 tiles / 9 families,
grouped, all real) → basics (name/sport/community/dates/entries — the
entry point is role-gated: only shown once `GET /me/communities-managed`
returns at least one community, since every competition here belongs to
one) → rules (one form per family) → registration (open/invite/approval,
capacity, waitlist) → review (changed-from-defaults diff, everything else
collapsed). One new domain file, [src/components/competition-forms.tsx](src/components/competition-forms.tsx),
holds every family's rule form plus the shared field primitives
(`SelectRow`/`NumberRow`/`ToggleRow`/`MultiSelectRow`) and per-format
default mirrors (must stay in sync with `api/src/competitions/format-rules/*.ts`
if the backend's field tables ever change). Ladder/Bracket/Pool field
labels intentionally reuse the charter document's existing
`charter_field_*`/`charter_val_*` i18n keys (`src/components/charter.tsx`)
rather than a parallel set — one source of truth for that terminology.
League/Box League/Team/Custom's fields are new keys, added to all five
locales in the same commit per the CLAUDE.md i18n rule.

**Deviation resolved in Stage 8.8** (see below): the "No competition-detail
route" deviation above and the missing `BracketView`/`TableView`/
`RoundListView`/`TieSheetView` renderers no longer stand.

## Stage 8.8 (Competition Detail Viewers) — done 2026-07-28

New [app/competition/[id].tsx](app/competition/[id].tsx) — one route for
every format family, replacing the Stage 5/8.7 "list-only, Ladder-only
inline expand" gap. Confirmed before building that `BracketView`/
`TableView`/`RoundListView`/`TieSheetView` genuinely never existed
anywhere in the codebase (only `LadderView` ever shipped, per the
deviation note above and `VERIFICATION-REPORT.md`'s Stage 8.7 resolution)
— this was real new work, not a rewrite of something reusable. The four
new renderers live in [src/components/competition-views.tsx](src/components/competition-views.tsx),
built in real RN (`@/theme/tokens`, i18n, logical style props,
`IBMPlexMono` numerals) using `docs/prototypes/rally-competition-page.jsx`
(a JSX/Tailwind mockup, not part of the codebase) purely as a visual
blueprint. `LadderView` is unchanged, reused as-is.

Dispatch in `[id].tsx` is entirely by `Stage.type` plus the
`bracketSection`/`boxLeague`/`compassDirection`/`cycleNumber` bookkeeping
the Stage 8.8 backend work tags onto `Stage.config` — never by
`formatType`/variant string comparisons (mirrors the backend's own
composition rule, see `BACKEND-DONE.md`'s Stage 8.8 section). Entry
lookups are competition-wide, not `stage.entries` alone, since the
bracket family shares one Entry set across its winners/losers/final or
compass-chain stages.

The bracket views' round-to-round flow is pinned LTR under RTL, the same
treatment CLAUDE.md already mandates for scoreboards/set-scores — a
bracket draw is the same category of direction-independent structured
content, and pinning it guarantees the connector shapes never mirror
incorrectly (one code path, not two to keep in sync). Verified live in
fa/RTL: one Double Elimination bracket (winners/losers/grand final,
Persian round labels), Compass (East/West direction tabs, West correctly
seeded from East's round-1 losers), Box League (per-box tables + a cycle
selector, including switching to an archived cycle and seeing it still
correctly show the pre-rollover box membership with an "Archived" badge),
Team (`TieSheetView` with 3 labeled rubbers), and a 2-stage Custom
(round robin → knockout) — all rendered correctly with zero console
errors, Persian digits, Jalali dates, and Vazirmatn active throughout.

`src/components/competition.tsx`'s Playing/Organizing rows now navigate
to the new route instead of the old ladder-only inline expand.
`src/api/types.ts`'s `FixtureStatus` was fixed to match the real Prisma
enum (`pending/scheduled/played/walkover/voided`) — it had drifted to
fictitious `reported/confirmed/disputed` values that don't exist on the
backend.

**New deviation surfaced, not fixed (documented boundary):** the
detail screen's Fixtures section is read-only — the only score-reporting
surface in the app is chat-driven (`src/store/chat.ts`'s `postScore`,
tied to a conversation), which doesn't exist for bracket/pool/team/box
fixtures. Building a new reporting UI was out of this stage's "adapt
existing data" scope. Also, `Alert.alert`'s confirmation step (used by
the Box League "Close cycle" button, same pattern as
`community/[id].tsx`'s leave-confirmation) doesn't fire on React Native
Web — a pre-existing, app-wide web-target limitation, not new this stage.
Registration state on the detail header renders read-only (mode/capacity/
waitlist) — there is no backend endpoint for a player to join/leave an
existing competition (entries are only set at creation time today), so a
functional join/leave action would need new backend work beyond this
stage's scope.

**Both deviations above resolved in Stage 8.9** — see that section below.

## Stage 8.9 (Play Loop Completion) — done 2026-07-29

Closes both deviations Stage 8.8 left open.

**Registration.** The detail header's `RegistrationBadges` (renamed from
`RegistrationBadge`, kept as a pure display component) is joined by a new
`RegistrationAction` — renders Join / Request-to-join (approval mode) /
Waitlisted (with queue position, a distinct badge, not a relabeled
button) / Withdraw against the viewer's own most-recent Entry (handles a
withdraw-then-rejoin producing a second Entry row). `OrganizerActions`
gains a pending-requests list (Approve/Decline) and a waitlist list,
rendered independently of the existing cycle/knockout actions so a
competition with only registration requests to review still shows the
strip. New [src/components/confirm-dialog.tsx](src/components/confirm-dialog.tsx)
— a plain RN `Modal` (works on React Native Web, unlike `Alert.alert`,
confirmed to have no working substitute anywhere in the app) — used only
for this stage's new confirmations (withdraw, dispute), leaving the
three pre-existing `Alert.alert` call sites untouched.

**Reporting.** The Fixtures section is no longer read-only: a per-fixture
"Report result" action (participant, no result yet) opens a new
[app/competition/report-result.tsx](app/competition/report-result.tsx)
sheet built on a shared [src/components/score-entry.tsx](src/components/score-entry.tsx)
`ScoreEntryForm` — extracted out of the ladder chat flow's own
`app/match/report-score.tsx` keypad with no behavior change there, now
reused by both. Once a result exists unconfirmed, inline Confirm/Dispute
render for the eligible responder (organizer, or a participant who isn't
the original reporter) via `ConfirmDialog` rather than a direct tap for
Dispute. The organizer gets a "Disputed results" list opening the same
report-result screen in an override mode (entry names instead of
"you"/opponent, submits to the new override endpoint). Team's rubbers
needed no separate reporting UI inside `TieSheetView` — they're already
listed as their own rows in the generic Fixtures section, so the same
one reporting surface covers every format family including Team,
deliberately not a second bespoke UI.

`src/api/types.ts`: `Entry` gains `status`/`createdAt`;
`RegistrationConfig` gains `invitedUserIds`; `Competition` gains
`scoringFormatConfig` (present on the wire since Stage 7, never typed on
the frontend before this stage needed it for `ScoreEntryForm`'s
presentational scoring hint); `ActivityCardData` gains `joined` for the
new `tournamentRegistration` feed card
(`TournamentRegistrationCard` in `src/components/feed.tsx`).

New i18n keys (registration states, waitlist, report/confirm/dispute/
override, scoring hints) in all 5 locales, added in the same commit as
each feature per the standing rule.

**fa/RTL verification**: live browser session against the real backend
and a rich pre-seeded dataset (multiple Ladder/Bracket/Team/League/Box/
Custom competitions). Confirmed correct: the competition-detail header's
`RegistrationBadges` fa labels (`ثبت‌نام آزاد`), Jalali dates (`۰۶ مرداد
۱۴۰۵`), `TieSheetView`'s rubber labels (`بازی ۱/۲/۳`), the Fixtures
section's fa "vs" text (`Pinehurst مقابل Bayview`), and the full
15-tile/9-family creation wizard (pre-existing, re-confirmed intact).
`RegistrationAction` correctly renders nothing for the organizer's own
competitions (verified by code path — the seed account used for this
session's browser pass is the organizer of every reachable competition,
so the Join/Withdraw button states themselves weren't directly
click-tested in this pass; they use the same `Text`/`Pressable`/
`ConfirmDialog` primitives and the same `t()` keys already confirmed
correct elsewhere, and are exhaustively exercised live — join, leave,
approve, decline, invite, waitlist promotion, report, confirm, dispute,
override — by this stage's e2e suite and its narrated multi-format
simulation against the same real backend, see `VERIFICATION-REPORT.md`'s
"Stage 8.9 resolution"). No missing-translation fallback text or raw
i18n key names observed anywhere in this pass.

## For Stage 7 (backend)

- `PartnerRequest`, `CoachProfile`, `ClubSummary`, `EventSummary`, `VenueSummary`
  in [src/types/engine.ts](src/types/engine.ts) are the shapes the backend should
  match field-for-field — they were written against the v2.1/v2.3 docs, not
  invented ad hoc.
- The reserved-but-unrendered `CoachProfile` fields (`rating`, `reviewCount`,
  `availability`, `studentCountPublic`) must still exist in the backend schema
  per v2.1 — the frontend contract is "accept and ignore," not "omit."
- Search is a local in-memory index over mock arrays; Stage 7 needs a real
  search/filter endpoint with the same section taxonomy and filter set (sport/
  distance/level/languages) so the frontend swap is a data-source change only.

## Verification performed

- `npm run typecheck` clean before every commit in this stage.
- Boot-checked after every commit, no red screen.
- Full fa (Persian) walkthrough of every tab in a live browser session: Home,
  Alerts, Competitions (incl. expanding the Playing card into the ladder detail
  view — standings table and upcoming-games dates), Explore (search "padel",
  opened a coach, applied to a partner request — button correctly flips to
  "درخواست ثبت شد"), Messages (inbox correctly lists the coach dm created via
  Contact). Mirrored RTL layout, Vazirmatn font, Jalali calendar dates, Persian
  digits confirmed throughout, including thousands separators (`۲٬۳۴۰`) and
  decimal separators (`۲٫۰`). UGC (player/venue/club names, bios) correctly left
  unlocalized in every case checked.
- **"Me (both facets)" was not verified** — it doesn't exist. Only the single-facet
  "Me" screen exists; see the Player|Coach facet switcher deviation above.
- `npx expo-doctor`: 18/18 checks passed.
- Zero `// REVIEW` translation markers exist anywhere in `src/i18n/index.ts` —
  every key added this stage was translated with confidence into all five locales.

## Commits (this stage, newest last)

```
376b3bb Stage 5 infra: engine types + chat store extensions for Explore
e033d3b Add Explore universal search (Stage 5 deliverable 1/3)
65a9d93 Add Explore zero-state discovery shelves (Stage 5 deliverable 2/3)
3c8a672 Add Partner Finder create + browse (Stage 5 deliverable 3/3)
```
