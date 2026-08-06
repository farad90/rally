# Rally — Player Connection & Game Discovery (v1)

**Status:** Decided, ready for implementation planning. **Not yet built** — this document defines scope; implementation is a separate, later effort.
**Owner decision log:** every decision below was made explicitly by the product owner across a structured Q&A pass, cross-checked against the real, current state of the `Rally-app` repo (not assumed) before being finalized. Where the repo already had something relevant built, that finding is called out — this is as much a **gap-closing plan against real code** as a fresh spec.
**Revision history:** §§1–13 decided first pass (2026-08-05). §14 (UX/UI interaction-quality refinement — zoom/selection, social action bar, likes list, threaded replies, navigation gestures, FAB, permission-first UX) added same day as a second decision round.

---

## 1. Problem statement

Rally exposes many features (Tournament, Community, Ladder, Challenge, Events) but doesn't guide a player toward a next action. The redesign goal: every time someone opens Rally, there should be one obvious answer to *"what can I do here today?"* — centered on the platform's actual core loop: **find someone to play with, arrange the game, play, record the result, build reputation.**

## 2. Product philosophy — dual path (decided)

Rally does **not** pivot away from being Competition-Engine-centered. The v2 architecture (`docs/rally-ux-ui-system-v2.md`) stays the backend's spine — Entry/Stage/Fixture/ProgressionRule/StandingPolicy are unchanged, and ladders/tournaments/leagues remain first-class.

What changes is the **front door**. Home presents two equally-weighted primary actions, not a ranked hierarchy:

- **Find a partner** → casual/spontaneous play (Looking for Game, Friendly Match)
- **Compete** → structured play (Ladders, Tournaments, Leagues — existing Competitions tab)

This is a UX reframing, not a backend rewrite. The Competition Engine keeps its existing scope; casual play gets an equally visible, independently-scoped path alongside it, not underneath it.

## 3. Roles (no change to the existing model)

Rally already has the right model: capabilities (`player | coach | organizer | club_manager | vendor`) on one account, switching role changes authoring context only, never identity (v2 doc). This spec does **not** introduce "Player" and "Community Owner" as separate user types — that phrasing in the original draft plan was a simplification, not a new requirement. UI visibility (e.g. management actions only showing for an active `manager` Membership) already follows this pattern elsewhere (competition creation, community management) and the same convention extends here with no schema change.

## 4. Current-state audit — what already exists

Before scoping new work, here's what a repo investigation confirmed is **already real and shipped**, which changes this from a greenfield build to a gap-closing one:

| Area | Current state |
|---|---|
| **Partner Finder** | Real backend (`PartnerRequest` model, `api/src/partner-requests/`), live in Explore. Fields: `sportId`, `levelMin`/`levelMax` (Float — already NTRP-style numeric), `scheduledAt` (one-time only), `venueId` (**required**, no city-only fallback), `format` (singles/doubles only), `playersNeeded`. |
| **Participation model** | `apply` → creator `accept`s each applicant individually (not instant-join). Idempotent both ways. |
| **Group coordination on fill** | **Already builds a real group `Conversation`** (creator + every accepted applicant) via `ConversationsService.createGroupInternal`, posts a `partner_group_created` system line, the moment a request reaches `playersNeeded`. Conversation/ConversationMember/Message already support N members — not a 1:1-only model. |
| **Venue directory** | Real, crowdsourced `Venue` model: `name`, `city` (string, no lat/lng), `courts` (string list), optional `communityId`. |
| **Skill level UI** | The Partner Request creation screen already uses a numeric NTRP-style chip scale (1–7 in 0.5 steps). Explore's separate player/coach search still uses the older 3-bucket (beginner/intermediate/advanced) filter — the two are **not yet reconciled**. |
| **Friendly/ad-hoc match reporting** | `reportAdHocMatch` (chat-local) already exists: two known people report a score directly in a DM. **Deliberately** never touches `Fixture`/standings and — confirmed by reading the code — **never creates an Activity either**, so today it is invisible in feed/profile/history. This was intentional scope at the time it was built, not a bug. |
| **"Challenge a player" entry point** | **Was deliberately removed** (Stage 7.5) because there was no real backend target-picker for a generic invite outside Ladder — challenging today only happens inline from a real ladder's Rankings rows, scoped to that Stage's Entry ids. There is currently no way to privately invite a specific known player to a friendly (non-ladder) match. |
| **Trust / reviews** | Does not exist. `Comment`/`Like` exist (Phase 4) but there is no player-to-player match rating or reputation aggregate anywhere. |
| **Location/geo** | No `lat`/`lng` anywhere in the schema. The team already made this exact call once before (Roadmap V2 B8, Explore's player/coach proximity filter) and chose city-string matching over real geocoding specifically to avoid a map-vendor dependency — same trade-off applies here. |
| **Navigation** | 5 tabs, locked since the v2 migration: Home · Alerts · Competitions · Explore · Me. Adding a 6th tab is a real, non-trivial IA change (route registry, i18n, every cross-reference). |

## 5. Scope for this phase (v1)

**In scope:**
- Home: a dual-CTA "what do you want to do" entry point (Find a partner / Compete)
- Extend **Explore**'s existing Partner Finder into the fuller "Looking for Game" concept (no new tab)
- A real **Friendly Match** invite → play → record loop, closing the two gaps above (no invite mechanism, no history visibility)
- Ladder Match keeps its existing, already-correct entry point (ladder Rankings rows) — just needs a clearer label/CTA so it isn't confused with Friendly
- Trust & Reviews (post-match rating), gated to confirmed participants only
- Data-model additions to `PartnerRequest` (purpose, mixed doubles, optional venue/city-only fallback), withdraw/remove, auto-expiry

**Explicitly out of scope for v1** (see §10):
- Ranked Match, Tournament Match, Community Match as challenge types
- Real lat/lng geolocation / distance filtering
- Recurring/repeating availability
- Instant-join (keeps existing apply→accept model)
- Community-gated posting (stays app-wide)
- A new bottom-tab

## 6. Navigation (decided)

No new tab. Discovery (Nearby Games / Looking for Players / Available Players) lives inside the existing **Explore** tab, extending its current Partner Finder shelf/section rather than duplicating it elsewhere. Explore's existing "Clubs / Events / Venues / Partner requests" section pattern (`src/components/explore.tsx`) gets a "Looking for Game" section in the same shape.

## 7. Home — main action (new)

Home gains a top-of-feed action row, above the activity feed, with two entries:

- **"Find a partner"** → opens Looking for Game create flow (`app/partner-request.tsx`, extended)
- **"Compete"** → opens Competitions tab / competition creation, per existing role gates

This does not replace the Activity feed below it — it's a header element, matching the "what's on your mind" pattern from the original brief, sized appropriately (not a full takeover screen).

## 8. Challenge system (decided)

**v1 ships exactly two match types**, not the original plan's five:

1. **Friendly Match** — private, one-on-one, independent of any community or competition.
2. **Ladder Match** — existing mechanism, unchanged, reached from ladder Rankings rows (only shown where both players share an active ladder Entry — this rule was already correct in the original draft and needs no change).

Ranked Match, Tournament Match, and Community Match are **not** built in v1 (§10).

### 8.1 Friendly Match — invitation

New structured chat message type, `friendly_match_proposal`, mirroring the existing `schedule_proposal`/`training_request` pattern's chat mechanics (same DM, same accept/decline shape, same `ConversationsService`/`MessagesService` machinery) — but a lighter payload, refined 2026-08-05: the invite carries only **format** (Singles/Doubles) and an **acceptance deadline** (how long the invite stays open), never a predefined date/time/venue. From a player's profile, a "Challenge" button opens (or reuses) a DM with the target user and posts this proposal. No new global user-search "invite" screen is needed — the profile screen already has the target user resolved. This deliberately does **not** resurrect the generic Stage-7.5-removed Challenge picker; it's scoped to "a specific person you're already looking at," which is exactly the case that screen had no real backend for.

Full flow: profile → **Challenge** → pick **Friendly Match** → choose **Singles/Doubles** → set **acceptance deadline** → send. Opponent **accepts** (declines/expires otherwise) → match is "active," no community required. Either player submits the result once played (existing `reportAdHocMatch`); the other **confirms** it; on confirm, the match publishes to the feed (§8.2's `Activity` emission). If the deadline passes unaccepted, the invite auto-expires — same sweep-job shape as §9.4's `PartnerRequest` expiry, applied to a second message/entity type.

### 8.2 Friendly Match — result & history

Once played, either side reports the score via the **existing** `reportAdHocMatch` flow (chat-local, no `Fixture`, no standings impact — unchanged). The one addition: on confirm, it now also creates a real `Activity` (`matchResult` type, the same type real Fixture-backed matches use) so the match appears in the feed and in both players' profile history. It still never touches any `Stage`/standings — this is purely a visibility fix, not a re-architecture into the Competition Engine. (Reconciles the original brief's "must show in history" requirement without inventing a synthetic Competition/Stage per casual match, which would have been materially heavier for no real benefit.)

## 9. Looking for Game (decided — extends existing `PartnerRequest`)

Not a new concept — this is the existing Partner Finder, extended per the original brief's own "Available is a property, not a separate feature" principle, which the current implementation already honors structurally.

### 9.1 New/changed fields on `PartnerRequest`

- **`purpose`**: Match | Practice Rally | Friendly Game | Training (new — doesn't exist today, only `format` singles/doubles does)
- **`format`**: add **Mixed Doubles** as a third value (currently only singles/doubles)
- **Location**: `venueId` becomes optional. New: "Do you already have a court?" Yes → pick from `Venue` directory (existing flow, unchanged). No → free-text/selected **city** only (reuses the same city-string precedent as B8's Explore proximity filter — no new geo dependency).
- **Players needed**: unchanged (`playersNeeded`, existing stepper)
- **Skill level**: unchanged — already numeric NTRP-style (`levelMin`/`levelMax`), confirmed matching the decided scale. **Follow-up, not v1-blocking:** Explore's separate 3-bucket player/coach level filter should eventually reconcile with this numeric scale; flagged, not solved here.
- **Availability**: stays one-time (`scheduledAt`) only. Recurring availability is explicitly deferred (§10).

### 9.2 Participation model (decided — kept, extended)

Keeps the existing apply → creator-accepts flow (not instant-join) — the product owner's call, given it already has the right shape for avoiding spam/mismatched joins. Two additions, neither exists today:

- **Withdraw**: an applicant or an already-accepted participant can remove themselves.
- **Remove**: the creator can remove an accepted participant.

Both need to correctly unwind the group Conversation membership if the request was already `filled` (e.g. a withdrawal after fill should reopen the slot and demote status back to `open` if capacity drops below `playersNeeded` — a real rule to nail down at implementation time, not fully specified by the original brief).

### 9.3 Scope

App-wide, not gated to community membership — matches the current implementation exactly (no `communityId` on `PartnerRequest` today). No change needed here, just confirming it as intentional rather than an oversight.

### 9.4 Expiry (new)

A `PartnerRequest` whose `scheduledAt` has passed and is still `open`/unfilled auto-transitions to a closed/archived state. This needs a new scheduled sweep (same shape as the existing `deadlines`/`box-rollover` BullMQ repeatable-job pattern) — doesn't exist today.

### 9.5 Post-join coordination

**Already built, no new work needed.** The real group Conversation + `partner_group_created` system message on fill is exactly the "temporary group chat" the original brief asked for. Confirm/cancel/discuss-details happens through the existing structured-message chat surface — no new chat primitive required.

## 10. Explicitly deferred (not in v1)

Stated plainly so nobody mistakes silence for an oversight:

- **Ranked / Tournament / Community Match** challenge types — v1 is Friendly + Ladder only. Each of these needs its own real design pass (Ranked needs a rating field that today only exists as an unused reserved schema field; Tournament/Community need to connect into existing registration flows, which is real but separate work).
- **Real geolocation** (lat/lng, distance radius, live map with pins beyond a city-grouped visual) — blocked on a map/geocoding vendor choice, the same class of blocker A12 (OTP/push) already carries. City-string + a map *visualization* of city-matched results is the v1 ceiling.
- **Recurring availability** ("every Monday and Wednesday") — one-time slots only in v1.
- **Instant-join** — apply→accept stays.
- **Community-gated Looking for Game** — stays app-wide.
- **A new bottom tab** — Explore absorbs discovery.

## 11. Trust & Reviews (decided — build now)

New subsystem, doesn't exist today.

- **Eligibility**: only two users who share a **confirmed** completed match — a real Fixture-backed result (any competition format) OR a Friendly Match confirmed via §8.2's flow — can review each other. Enforced server-side against real participation records, not client-trusted.
- **Categories**: Sportsmanship, Communication, Punctuality, Overall experience (as the original brief proposed — no objection raised, adopted as-is).
- **Profile display**: aggregate rating + match count + "would play again" percentage, shown on the profile alongside existing stats.
- **Anti-abuse**: one review per (reviewer, reviewed, match) tuple; no open/unrestricted reviewing outside a confirmed shared match.

## 12. Data model summary (for implementation planning, not final)

- `PartnerRequest`: add `purpose` (enum/string), extend `format` to include `mixedDoubles`, make `venueId` nullable + add `city` (string, mirrors `Venue.city`), add participant withdraw/remove support (likely restructuring `applicantUserIds`/`acceptedUserIds` handling, not necessarily new columns), add an expiry sweep.
- New structured message kind: `friendly_match_proposal` (mirrors `schedule_proposal`).
- `MessagesService`'s ad-hoc score-confirm path: add one `ActivityService` call to emit a `matchResult` Activity when `fixtureId` is null (currently only branches when it's set).
- New: `Rating`/`Review` model (or similarly named) — reviewer, reviewed, matchRef (Fixture id or Activity id — same polymorphic-target precedent `Comment`/`Like` already established), categories, createdAt. Needs the same one-review-per-pair-per-match uniqueness discipline `Like` already uses.
- No schema change needed for group chat coordination (already real).

## 13. Open implementation-time defaults (not blocking, stated per this project's own "propose a default, keep moving" convention)

- Whether "Looking for Game" gets renamed in-product from "Partner requests" or keeps its current label — default: keep existing i18n keys/labels (`create_partner_request`, `search_partner_requests`) to avoid an unnecessary string-churn pass across 5 locales; revisit only if user testing shows the name is confusing.
- Exact wording/CTA for "Challenge" vs "Friendly Match" on a profile screen — default: a single "Challenge" button that opens a small type sheet only when the viewer and profile owner share an active ladder (Friendly always available, Ladder Match only shown when applicable) — mirrors the original brief's own rule.
- Whether withdrawal that drops a filled request below capacity reopens it to new applicants automatically or requires the organizer to manually reopen — default: auto-reopens (status back to `open`), organizer can still cancel outright.

---

## 14. UX/UI refinement pass — Instagram-quality interaction polish (added 2026-08-05)

A second decision round, layered on top of everything above. Goal: closer to Instagram's interaction quality, without abandoning Rally's own design system (`src/theme/tokens.ts`, card anatomy, RTL rules, i18n discipline) — these are refinements and real gaps to close, not a visual rebrand. As with §4, each item below was checked against the actual repo before being scoped; several turned out to already be substantially built.

### 14.1 Browser interaction hygiene (new, low-risk)

Add to the web shell (`app/+html.tsx`) and a small global stylesheet:
- `user-scalable=no, maximum-scale=1` on the existing viewport meta tag (currently allows pinch zoom).
- `touch-action: manipulation` app-wide to kill double-tap-to-zoom without disabling legitimate scroll/swipe gestures.
- `user-select: none` on non-text UI chrome (buttons, icons, nav) via a global rule, with an explicit `user-select: text` carve-out preserved on real text content, inputs, and `TextField`/`TextArea` — the existing accessibility work (A8) must not regress; every input stays selectable and focusable.
- `draggable="false"` / `-webkit-user-drag: none` on `<img>`-rendered content (avatars, card images) to stop accidental image drag.
- `-webkit-touch-callout: none` scoped to non-text elements only, to prevent long-press context menus on things like avatars/icons while leaving long-press-to-select working normally on real text.

This is a Telegram Mini App (`+html.tsx` already loads the Telegram Web App SDK) and a standalone web build both, so this fixes real accidental-zoom/selection complaints on both surfaces, not just a cosmetic web nicety.

### 14.2 Social action bar — polish, not a rebuild

`ActionBar` (`src/components/ui.tsx`) already exists with real accessibility labels (A8) and a like-button "pop" animation (C7). This is a **design QA pass**, not new architecture: review icon size/spacing/touch-target consistency against the rest of the design system's own `space`/`radius` tokens, confirm vertical rhythm matches Instagram's tighter icon-row spacing without breaking the existing 44pt minimum touch-target rule, and confirm every icon in the row (like/dislike/comment/share) uses the same Feather set at a consistent size — no new icon library needed.

### 14.3 Like interaction — already real, confirmed

Checked directly in `ActivityEngagement` (`src/components/feed-cards.tsx`): the like toggle is **already optimistic** (flips `liked`/`likes` state immediately, calls the API, reconciles with the real server response, and **already rolls back** both `liked` and the count on failure with a toasted error). The "pop" animation already exists (C7). Nothing architectural is missing here — the only real change is §14.3.1 below.

**14.3.1 — Liked-heart color (decided, explicit exception to the locked design rule).** Rally's own hard convention reserves red/green strictly for win/loss inside match content. The product owner explicitly chose a literal Instagram-style red heart for the liked state anyway — a deliberate, informed override, not an oversight. **This exception is scoped narrowly to the like-heart fill color only** — it does not reopen the broader red/green rule for anything else in the app (win/loss coloring, amber for organizer/pending, etc. all stay exactly as locked). Document this directly in `tokens.ts`/`ui.tsx` as an intentional, named exception when implemented, so a future session doesn't "fix" it back per the general rule.

### 14.4 Likes list modal (new)

Doesn't exist today. New `GET /activities/:id/likes` (paginated — same cursor convention `ActivityController`/`MessagesService` already use elsewhere) backing a modal: avatar, name (Rally has **no username field** — confirmed in this same repo's own account-deletion work; the original brief's "username (if available)" already anticipates this — omit it, name-only), and a **Follow** button reusing the existing Phase-5 Follow system (`useFollowMutation`/`useUnfollowMutation`, already built) — genuinely "future-ready" since following infra is real today, not stubbed. Smooth modal animation via the same `Animated` primitives C7 already established (no new animation library).

### 14.5 Comments — collapsed by default (already mostly real, UI treatment needs a change)

Confirmed in `ActivityEngagement`: comments are **already** never fetched until the user expands them (`loadComments` only fires on first `toggleComments`) — the performance requirement is already met. What's missing is the exact Instagram-style affordance: today expand/collapse is driven purely by tapping the comment icon in `ActionBar`, with no visible "View all N comments" text row when collapsed. Add that text row (using the existing `commentsCount`), tappable, same expand behavior already wired up. Once expanded: comments, composer, and (§14.6) replies — keyboard handling via the existing `TextField`/`KeyboardAvoidingView` patterns already used elsewhere in chat.

### 14.6 Threaded replies — one level only (new)

`Comment` has no parent reference today (confirmed against the schema) — genuinely new. Add `Comment.parentCommentId String?` (self-referencing, nullable — a top-level comment has `null`). Application-enforced, not a DB constraint: replying to a reply attaches the new row to that reply's own `parentCommentId` (the original top-level comment), never to the reply itself — exactly the "still belongs to the parent comment" rule from the brief. `CommentsService` needs one guard (reject/redirect a reply-to-a-reply to the correct top-level parent) rather than a recursive depth check, since depth can only ever be 0 or 1 by construction once that guard exists. Delete/edit authorization (the existing fixed matrix — author edits, author/card-owner/community-admin deletes) applies unchanged to replies.

### 14.7 Navigation gestures — web-only swipe back/forward (new, scoped)

The brief itself scopes this to "Web App." Implement browser-history-backed swipe: swipe toward the trailing edge → `router.back()` (browser Back), swipe toward the leading edge → forward, using the History API already implicit in `expo-router`'s web behavior — not a native gesture reimplementation (native iOS already has system swipe-back; this section doesn't touch native). **Must respect RTL**: "swipe right = back" in an LTR locale is "swipe left = back" in fa/ar — direction should be derived the same way `LtrRow`/logical-props already handle direction elsewhere, not hardcoded. **Must yield to horizontal carousels**: implemented as a low-priority gesture recognizer at the screen-stack level that only claims the gesture when no child horizontal `ScrollView`/`FlatList` has already captured it (e.g. sport-chip rows, any image carousel) — a technical default, not a product call.

### 14.8 Pull-to-back (scoped down from the original brief)

Investigated first: no screen in this repo currently uses a "•••" menu in place of a Back button — most screens already use `StepHeader`, which has a real, labeled back chevron (confirmed accessible per A8). **Decided scope: pull-to-back is added only to modal/sheet-presented screens that have no header/back affordance at all** (e.g. `app/create.tsx`'s bottom sheet, `ConfirmDialog`-style presentations) — not layered redundantly on top of every `StepHeader` screen. Trigger only at `scrollY === 0` plus a real pull-distance threshold, animated dismiss via the same `Animated` primitives already in use (C7) — no new gesture library needed beyond what a `PanResponder`/existing gesture stack already provides.

### 14.9 Floating "+" (FAB) — role-based content, not removed (decided)

Investigated first: the FAB (`app/create.tsx`) already renders as a **bottom sheet** (a `Pressable` list inside a sliding sheet, not a full-screen navigation), and today unconditionally lists `report_match`/`competition`/`community`/`event`/`poll`/`announcement`/`news`/`partner_request`/`listing` to every user regardless of role.

**Decided (UX recommendation, since the product owner deferred to it):** keep the FAB itself — its existing bottom-sheet interaction is already the right, lightweight pattern the brief was asking for (no full-screen takeover needed, it doesn't have one). What changes is **strictly filtering `OPTIONS` by what the current user can actually do**, per §14.10's permission-first principle:
- A plain **Player** (no active `manager`/`organizer` role in any community) sees exactly two rows: **Report a match** and **Find a partner** (`partner_request`) — their real, already-existing actions, nothing else.
- A **Community Owner** (active `manager` Membership in ≥1 community, or the `organizer` role) sees the full existing list, further filtered per-item to communities/competitions they actually manage where that distinction matters (e.g. "Create Tournament" only meaningful inside a community they manage — same role-gate `app/competition/new.tsx` already applies downstream, just surfaced earlier at the FAB level instead of failing later).

This directly reuses and generalizes the existing role-gating pattern already proven in competition creation (Stage 8.7) — no new permission model, just applying the existing one one level higher in the flow.

### 14.10 Permission-first UX (decided — standing principle + separate follow-up audit)

**Adopted immediately as a standing rule for all new/touched work going forward, starting with everything in this document:** if a user cannot perform an action, the control (button, menu row, FAB entry, context-menu item, nav destination, shortcut) is **hidden**, never shown-disabled or shown-then-rejected with a "you don't have permission" message. This already matches the project's own existing convention in several places (competition creation's role gate, admin-only routes) — this section makes it explicit and universal rather than case-by-case.

**A full, dedicated audit of all 49+ screens for permission-hiding consistency is out of scope for this document** — correctly sized as its own follow-up task (matching this project's own precedent for "L, a week+" work, e.g. B10/B6/B11's own incremental-scope pattern) rather than attempted as a rider on this effort. This document's own new surfaces (FAB, Challenge button, Looking for Game create/withdraw/remove) are built permission-first from the start; the broader sweep across every pre-existing screen is a separate, explicitly tracked task once this phase ships.

---

*Next step, once this is reviewed: implementation planning (backend schema/migration + service changes, frontend screens, i18n across all 5 locales, RTL pass) — a separate effort per this project's own phased-session convention.*
