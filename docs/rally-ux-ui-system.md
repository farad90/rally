# Rally — UX/UI System v1.0

**The global social and competitive platform for racket sports.**
Positioning: Strava's activity culture + Facebook's feed mechanics + LinkedIn's identity model + a real tournament engine — for tennis, padel, and pickleball.

---

## 1. Product framing

One sentence: *Rally is where a racket-sports life happens — matches, rivals, ladders, events, and identity, in one feed.*

Three product truths that drive every design decision:

1. **The match is the atomic content unit.** Everything social (posts, photos, comments, rankings) hangs off real matches and real events — not free-form status updates. This keeps the feed authentic like Strava, not noisy like a generic social network.
2. **One account, many hats.** A person is a Player on Tuesday and a Tournament Organizer on Saturday. Role is a lens, never a login.
3. **The ladder is the community.** Ladders, clubs, and tournaments are the "groups" of Rally — the source of most feed content, notifications, and reasons to return.

---

## 2. Information architecture

```
Rally
├── Home (global activity feed)
│   ├── Scope filter: All / My ladders / My clubs / Connections / Tournaments
│   ├── Feed cards (8 types, see §6)
│   └── → deep links: User profile · Ladder page · Event page · Match detail
├── Notifications
│   ├── Actionable (challenges, requests, invites — inline Accept/Decline)
│   └── Informational (likes, comments, mentions, reminders, birthdays)
├── Ladders
│   ├── My ladders (switcher)
│   └── Ladder page: Rankings / Matches / Stats / Calendar
│       ├── Player rows → profiles
│       ├── Form graph, ranking trend, streaks
│       └── Season info, rules, admins
├── Discover (v1 placeholder tab → future hub)
│   ├── Partner Finder            (v1.1)
│   ├── Mini Tournaments          (v1.1)
│   ├── Marketplace               (v1.2)
│   └── Coaching                  (v1.2)
├── Me (Profile)
│   ├── Identity: photo, name, age, city, bio, socials (IG/TG/WA)
│   ├── Sports & levels (per-sport rating)
│   ├── Stats: matches, W/L, rank, achievements
│   ├── Role switcher: Player / Organizer / Club manager / Coach / Vendor
│   └── Settings: privacy, news opt-in, language, notifications
└── Overlay surfaces (not tabs)
    ├── Global search: players, clubs, events, tournaments, ladders,
    │   coaches, partner requests, marketplace
    ├── Chat: private / group / event / tournament threads
    ├── Calendar: monthly smart calendar
    └── Create (+): report match · challenge · event · poll · post ·
        partner request · mini tournament
```

**Why Search and Chat are not tabs:** the brief fixes the tab bar at five slots with one reserved for the future. Search lives in the top bar (magnifier next to the bell in v1.1); Chat is reached from profiles, events, and shares. When Discover graduates from placeholder to hub, it absorbs Search entry points.

---

## 3. Account & role model

- **One account = one human = one graph** (friends, history, reputation follow the person).
- Roles are capabilities attached to the account: `player` (default), `organizer`, `club_manager`, `coach`, `vendor`.
- Acquiring a role: create a club → club_manager granted; create a tournament → organizer granted; coach/vendor via lightweight verification.
- **Role switcher** sits on the profile cover (see prototype). Switching changes *authoring context* — what you post as, which dashboards you see — never your identity or feed.
- Every post is stamped with the authoring role, shown as a chip next to the name (`PLAYER` teal, `ORGANIZER`/`CLUB MANAGER` amber). Readers always know *in what capacity* someone is speaking. This is the LinkedIn-style trust layer.

---

## 4. Design language

### 4.1 Color tokens

| Token | Hex | Use |
|---|---|---|
| `ink` | `#141A1F` | Primary text, active nav, primary buttons |
| `ink-2` | `#5C666E` | Secondary text |
| `ink-3` | `#98A1A8` | Meta text, timestamps |
| `paper` | `#F3F4F1` | App background (faint court-grey) |
| `card` | `#FFFFFF` | Card surfaces |
| `line` | `#E6E8E3` | Hairline borders |
| `court` | `#0E5F4B` | **Brand.** Deep court green — links, context chips, primary actions |
| `ball` | `#D8F24B` | **Signature.** Tennis-ball chartreuse — used *sparingly*: active-tab dot, challenge bolt, live markers, wordmark dot |
| `win` / `win-soft` | `#178A4C` / `#E4F4EA` | Winner accents, positive movement |
| `loss` / `loss-soft` | `#D24040` / `#FBEAEA` | Loser accents, negative movement, badges |
| `amber` / `amber-soft` | `#B97E17` / `#F9F0DC` | Organizer identity, countdowns, pending states |

Discipline rule: **one accent per card.** Win/loss green-red appear *only* inside match content; amber only for organizer/pending; `ball` never covers more than ~40 px of any screen. Everything else is ink on paper — that restraint is what reads as premium.

### 4.2 Typography

| Role | Face | Notes |
|---|---|---|
| Display | **Archivo** 700–800, −2% tracking | Names, screen titles, event headlines. Grotesque with athletic width — carries the sports-broadcast personality |
| Body | **Inter** 400–700 | UI text, feed copy |
| Data | **IBM Plex Mono** 500–700 | Scores, ranks, records, countdowns, times — anything numeric that must scan like a scoreboard |

The mono-for-numbers rule is a system-wide signature: a score is never set in the body face.

### 4.3 Shape, depth, motion

- Radius: 18 px cards, 12 px buttons, 999 px chips/pills.
- Elevation: two shadows only (`shadow` rest, `shadow-lift` heroes/toasts). Soft, cool-tinted, never dark.
- Motion: 150–250 ms ease-out on state changes; one orchestrated moment per interaction (poll bars filling, countdown pulse). `prefers-reduced-motion` respected globally.

### 4.4 Card-type differentiation (per brief: shadow/accent/icon, not color noise)

| Card type | Differentiator |
|---|---|
| Match result | Winner/loser panel tints + scoreboard strip |
| Challenge | Chartreuse "bolt" medallion + amber countdown |
| Accepted challenge | Dashed "waiting" status strip with pulse dot |
| Scheduled match | Fixture module: date block + weather chip + map strip |
| Event | Full-bleed court-green hero panel |
| Poll | Interactive option bars |
| Announcement | 3 px amber left rail + megaphone kicker |
| World news | 3 px steel-blue left rail + globe kicker + opt-in footnote |

---

## 5. Core component library

**Primitives:** Avatar (30/40/56, initials-gradient fallback, winner-ring variant) · RoleChip · ContextChip (ladder/event link) · Button (primary-ink, court, ghost) · SegmentedControl · FilterChip · Badge · Toast · Countdown · StatusStrip (pulse) · FormDots (last-5 W/L) · Sparkline · ScoreSet (mono set box) · IconButton · Stack (overlapping avatars).

**Composites:** FeedCard shell (Head → Body → ActionBar) · VersusPanel · DuelPanel · FixtureModule · EventHero · PollGroup · RankRow · StatTile · MedalCard · NotificationRow (actionable/informational) · CalendarWeekStrip.

**Universal ActionBar:** Like · Dislike · Comment · Share (Instagram story export + internal Rally chat). Identical placement on all eight card types — muscle memory over novelty.

**States required for every component:** default · pressed · disabled · loading (skeleton shimmer on card shells) · empty · error · success/confirmation. Examples shipped in the prototype: poll pre/post-vote, challenge pre/post-accept, RSVP both branches, notification actioned.

---

## 6. Feed card specs

Common header contract (every card): actor avatar → name (→ profile) → role chip → time → location if relevant → context chip (→ ladder/event page). Common footer: ActionBar.

1. **Match result** — VersusPanel (winner: green tint, ring, `WINNER` tag; loser: neutral panel, red `DEFEATED` tag — color-blind safe because labels carry the meaning, color only reinforces), set-by-set scoreline, venue/court, ranking-change strip ("moved up 3 · now #4"), photo strip (player-uploaded match/court/celebration photos, `+N` overflow).
2. **Challenge request** — DuelPanel with both ranks, live 24 h countdown (`17h 42m`), Accept / Decline. Post-accept the buttons morph into a status strip (state, not navigation).
3. **Accepted challenge** — confirmation line + "Waiting for players to schedule time and location" strip. Exists so the community sees momentum before logistics are set.
4. **Scheduled match** — FixtureModule: date/time block, weather chip, map strip with venue pin, Add-to-calendar + Directions.
5. **Event** — EventHero (type eyebrow, title, date, venue), participant stack ("6 of 8 spots"), *I'm participating / Not this time*; tap-through to details, rules, participant list.
6. **Poll** — single or multiple choice, anonymous flag shown in meta, results revealed only after voting (prevents herding), vote count + close date.
7. **Organizer announcement** — amber rail, plain rich text, authored under organizer/club role.
8. **Tennis world news** — opt-in only; every instance carries "Shown because Tennis news is on · Turn off in Settings." Transparency keeps the feed feeling owned by the user.

---

## 7. Key user flows

**Challenge lifecycle (the engagement engine):**
```
Browse ladder → tap player → Challenge → confirm
 → opponent notified (push + actionable notification + feed card, 24 h timer)
 → Accept ─→ "Accepted" card → in-chat scheduling assistant proposes slots
 │            (both calendars + venue availability) → Scheduled card
 │            → T-24 h reminder + weather → play → either player reports score
 │            → opponent confirms (24 h auto-confirm) → Match-result card
 │            → ranking recalc → "moved up N" → next rivals nudged
 └─ Decline / Expire → challenger notified; ladder anti-camping rules may apply
```

**Match reporting:** Report → pick scored sets (mono keypad) → add photos → opponent confirmation gate (dispute path → ladder admin) → publishes to feed + updates rankings + profile stats. Confirmation-before-publish is what keeps rankings trustworthy at global scale.

**Partner Finder (Couchsurfing-style):** Create request (sport, level range, date/time, venue/area, singles/doubles, players needed) → appears in Discover + Search + relevant club feeds → players apply with a one-liner → creator accepts/rejects → accepted set gets a group chat + calendar entry automatically.

**Mini tournament:** Organizer picks 4/8/16 → format (knockout / round-robin+final) → date, venue, fee optional → Event card published → registration fills the stack in real time → bracket auto-generated at lock → each round posts results to feed → winner card + achievement.

**Role switching:** Cover pill → sheet lists held roles + "Add a role" → switching swaps authoring identity and surfaces role dashboards (club admin, tournament desk) without touching the personal graph.

---

## 8. Secondary screens (specified for v1.x build)

- **Calendar** — monthly grid; activity days dotted by type (match `court`, training neutral, event `ball`, challenge amber). Day tap → sheet: time, opponent, location, duration, type (friendly / challenge / training / tournament). Conflict guard blocks double-booking and proposes nearest free slot. Participants can be added + notified; per-entry privacy (public / connections / private).
- **Chat** — private, group, event, and tournament threads; event/tournament threads auto-created and auto-membered; shared feed cards render as rich embeds.
- **Search** — one field, sectioned results (Players, Clubs, Events, Tournaments, Ladders, Coaches, Partner requests, Marketplace) with filters for sport, level, distance, date.
- **Marketplace** — listing card: photo, price, condition (New/Used chip), category (Rackets, Balls, Shoes, Accessories, Clothing), seller with reputation from their Rally identity. Store accounts = vendor role + subscription; store storefront pages. In-app chat for negotiation; payments out of scope for v1.2 (handoff), escrow later.

---

## 9. System states

| State | Pattern |
|---|---|
| Empty | An invitation, not a void: empty feed → "Join a ladder near you" + 3 suggestions; empty notifications → "You're all caught up"; empty ladder → "Invite your first 4 players" |
| Loading | Skeleton cards mirroring real card anatomy; no spinners in the feed |
| Error | Plain cause + retry: "Couldn't load new activity. Check your connection and pull to refresh." Never apologetic, never vague |
| Success | Toast with the *consequence*, not the mechanism: "See you Saturday 17:00 🎾" beats "RSVP saved" |
| Confirmation | Destructive/irreversible acts only (withdraw from tournament, delete listing) — everything else is instant + undoable |

---

## 10. Localization & RTL strategy

- All strings externalized from day one; ICU plurals; no text baked into images.
- Layout built on logical properties (`start/end`, flex order) so Persian/Arabic RTL is a mirror flip, not a rebuild. Directional icons (arrows, send) flip; scores, countdowns, and set boxes stay LTR-numeric inside RTL text (standard scoreboard convention).
- Font fallback chain per locale (e.g., Vazirmatn for Persian alongside Archivo/Inter metrics-matched); mono numerals stay IBM Plex Mono, which handles Arabic-Indic digits if chosen per locale.
- Dates/times per locale + venue timezone stored in UTC; "weekend" and calendar start-day localized (Sat–Sun vs Fri–Sat regions matter for a sports app).

---

## 11. Scalability & multi-sport architecture

- **Sport is data, not code:** a sport config defines scoring schema (sets/games vs points-to-11), team size, rating scale (NTRP 4.0 vs Padel B2 vs Pickleball 3.5), and card rendering hints. Adding squash or badminton = new config + icon, zero new screens.
- **Feed is a ranked service, not a table scan:** every card is an `Activity{actor, verb, object, context}` event — fan-out to followers/ladder members, ranked by affinity (your ladders > your clubs > connections > global). The scope filter maps 1:1 to fan-out audiences.
- **Ratings:** per-sport Elo-style points internally (shown as ladder points), self-declared level as the social label — keeps matchmaking honest without intimidating beginners.
- **Trust & safety before scale:** report/block on every profile and card, photo moderation queue on match uploads, dispute workflow on scores, organizer verification.
- **Growth loops built into v1:** Instagram share export (branded match-result story template = the acquisition engine), challenge notifications, "opponent available" nudges, birthday touches.

---

## 12. Roadmap snapshot

| Version | Ships |
|---|---|
| **v1.0** (this system) | Home feed (8 card types), Notifications, Ladders, Profile + roles, Discover placeholder |
| v1.1 | Partner Finder, Mini Tournaments, global Search, Chat, smart Calendar |
| v1.2 | Marketplace + vendor role, Coaching, club pages |
| v1.3+ | Localization wave (fa, ar, tr, de) + RTL, venues/booking, payments, pro news partnerships |
