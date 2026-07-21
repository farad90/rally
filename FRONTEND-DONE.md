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
- **No club-detail route.** Clubs surface only as search results/shelf cards
  (name, city, distance) — tapping one does nothing yet. No `Community`/
  `Membership` screens exist (those are Stage 7/Telegram-doc territory per v2.2).
- **No generic "other player" profile route or Player|Coach facet switcher.**
  `docs/rally-coach-architecture-v2.1.md` describes one profile page with a facet
  switcher shown when the coach role is held. This was never built — the only
  profile screens are "Me" (own profile, single facet, no switcher) and the
  dedicated coach-detail route above. Viewing another **player's** profile has no
  route at all yet. Flagged explicitly per the user's instruction to stop and ask
  when something depends on an open v2 §13 question — this is a scope gap, not an
  open question, so it's called out here rather than blocking.
- **Partner Finder acceptance is fully client-side/mock.** "Group conversation +
  calendar entry stub" means a local `Conversation` + a boolean flag — there is no
  real calendar integration and no backend notification fan-out.

## For Stage 6 (Auth/Onboarding/Settings)

- Language switcher already lives on Me ([src/components/profile.tsx](src/components/profile.tsx))
  — Settings should relocate it, not duplicate it.
- `findPerson`/`registerContacts` in `chat.ts` is a mock stand-in for a real
  user directory. Stage 6 auth should replace `'me'` (hardcoded current-user id
  used throughout `chat.ts`/`explore.tsx`) with the authenticated user's real id.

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
