# Rally — Competitions with non-members

Goal: an organizer can run a competition among any set of players, including
people without an account; those people can later claim their history by
mobile number; draws and results can be exported as PDF and image.

## Phases

| Phase | Scope | Status |
| ----- | ----- | ------ |
| 1 | Backend: guest players, phone normalization, link-only competitions, organizer result entry and correction | Done |
| 2 | `web/`: create and view single elimination, round robin/league, group + knockout; organizer result entry | Done |
| 3 | PDF and image export of draws, tables, results (browser-rendered; never includes numbers); read-only page for the share link | Done |
| 4 | Mobile verification in `web/`, then claim and merge | Not started — needs SMS delivery (Kavenegar) |
| 3b | Order of play (courts, start times, "followed by", "not before") and player photos in the draw | Done |
| 3c | Qualifying round before a knockout draw | Done |
| 3d | Mixed-doubles groups: one-set-to-6 (no-ad) scoring, hand-made group draw, neighbouring groups meet first, players-then-teams | Done |
| 3e | English names for guests (`GuestPlayer.nameEn`, shown in non-Persian/Arabic languages), group matches listed without round numbers, "create the knockout stage" instead of a draw when pairing is fixed, share links on `my-court.ir` | Done |
| Later | Other bracket variants, team, box, custom, a real Swiss pairing | Not started |

## Phase 1 contract

- `POST /competitions` — each entry may carry `guests: [{ guestPlayerId } | { name, phone? }]`
  next to `memberUserIds` (which may be empty). `listed?: boolean` defaults to
  `true` inside a community and `false` for a standalone competition.
  Guests are rejected for ladders (a ladder is player-driven).
- Entries expose `guestPlayerIds`; `Entry.name` is the display name.
- `GET|POST /guest-players`, `PATCH|DELETE /guest-players/:id` — owner only.
  Phones are stored as E.164 and never appear in competition responses.
- `POST /fixtures/:id/result/override` (`{ sets: [{a,b}] }`, organizer only)
  enters a result, or corrects one that already took effect.
- `POST /fixtures/:id/schedule` is unchanged.

### What a correction refuses

- anything after the next stage was drawn (group → knockout, box cycle, a
  compass direction that has already spawned the next one)
- a different winner when the next bracket match was already played
- a different winner in double elimination, compass, consolation, feed-in
  (score-only fixes are fine)
- a different winner in a standard ladder, or in a rubber of a decided tie
- walkovers, and a team tie itself (correct its matches)

## Phase 2 (web)

- `/competitions` (mine), `/competitions/new[?communityId=]`, and
  `/competitions/:id` — ladders and team events keep the older page.
- Competitions made here use `registrationConfig.mode: 'invite'`: nobody with
  the link can add themselves to a running draw.
- Group knockout seeding: every group winner is seeded above every runner-up,
  and two qualifiers of one group are kept apart in round one where possible.
- A player's unconfirmed report does not count in a table.
- Whoever entered or confirmed a result sees it, even for a private profile.

## Phase 3 (export and shared page)

- "Save image" (one PNG) and "Save PDF" (A4) on the competition view, built in
  the browser from the same response the screen shows — `web/src/lib/export/`.
  A hidden score stays hidden, an unconfirmed one keeps its "awaiting" label,
  and no phone number is in the data at all.
- PDF breaks only between rows, repeats a table's header, and gives a draw its
  own pages (more than 16 first-round matches are split into parts). Pages are
  pictures: the text in a PDF cannot be selected or searched.
- Long names wrap onto two lines (a pair breaks between the players); a draw's
  columns widen for them, and its PDF pages then hold half as many matches.
- An export waits for member names still loading and fails rather than writing
  a placeholder.
- Drawing writes one row per match in one transaction, so the database
  transaction limit is now 60s (a 40-player league overran the 5s default).
- **The share link now opens without an account.** Anyone who has it sees player
  names and results (never numbers) and can export them. This applies to
  standalone and public-community competitions; a private community still
  requires a signed-in member. Ladders and team events ask the viewer to sign
  in. Signing in from the page returns to it.
- An organizer's export can contain a private player's score that the organizer
  entered, since they see it on screen. Where the file goes is up to them.

## Phase 3b (order of play, photos)

- `PUT /competitions/:id/order-of-play` (organizer only) replaces the whole plan:
  `{ courts: string[], matchMinutes, slots: [{ fixtureId, court, day, seq, kind, time? }] }`.
  `kind` is `at` (starts at `time`), `notBefore` (`time`), or `after` (follows the
  previous match on that court; no time). A match left out is unplanned.
- It writes `Fixture.playSlot` and `Competition.schedulingConfig` only. It never
  touches `scheduledAt`/`status` and creates no deadline, notification or Activity
  (those are `POST /fixtures/:id/schedule`, which needs an exact time and two
  known opponents). A semi-final whose players are not decided can be placed.
- Times are **venue wall-clock** (`day` = `YYYY-MM-DD`, `time` = `HH:mm`), never a
  UTC instant, so "16:00" reads 16:00 to every viewer. A "followed by" match's
  time is estimated in the browser from `matchMinutes`; it is an estimate, shown
  as such.
- The first match of a court's day must be `at` or `notBefore`. Two matches cannot
  share a place; a court name must exist in `courts`; ladders have no plan; the
  rubbers inside a team tie are not placed.
- Every entry in a competition response carries `people`
  (`[{ name, initials, tone, avatarUrl, guest }]`, members first), resolved by the
  server so a share-link viewer sees names and photos. A guest has no photo (only
  initials) and no phone is ever in it. Pairs show two overlapping photos.
- The web editor warns when one entry is on two courts at overlapping estimated
  times (it cannot tell for matches whose players are not decided yet).
- The image and PDF export do **not** include photos or the order of play yet
  (cross-origin photos would taint the canvas).

## Phase 3c (qualifying round)

- Knockout only (`variant: 'single'`). `formatRulesConfig.qualifiers` = how many
  players come out of the qualifying round (1, 2, 4, 8 or 16); each entry may
  carry `qualifying: true`. Entries without it go straight to the main draw.
- Stage 0 (`bracketSection: 'qualifying'`) holds every entry. The qualifying
  players play a knockout cut off after enough rounds to leave exactly
  `qualifiers` winners (fewest rounds; byes fill a short field). Direct entries
  have no match there.
- `POST /competitions/stages/:stageId/advance-qualifiers` (organizer) builds the
  main draw once every last-round qualifying match has a winner: direct entries
  first (top seeds), then the winners, as the lowest seeds. It can run once.
- A qualifying winner can be corrected until the main draw is drawn; after that
  the normal "next stage already drawn" refusal applies.
- Needs more qualifying players than `qualifiers`, and at least two places in
  the main draw. A non-power-of-two `qualifiers` is refused (it would need
  several separate mini-brackets).
- In the web wizard the roster marks each team Direct or Qualifying.
- The order of play skips byes and, when it places matches automatically, never
  starts a round before the earlier round has finished.

## Phase 3d (hand-made groups, one-set format)

- Scoring preset `singleSet` (tennis): one set to six games (6-0..6-4, 7-5, 7-6), no deciding set; a second set is refused. `noAd` is sent as `scoringFormatConfig.noAd` (informational: points inside a game are not recorded).
- Group + knockout: each entry may carry `group` (0 = group A). Either every entry has one or none (then the snake draft applies). Every group needs at least two entries and `advancingPerGroup` may not exceed the smallest group. Refused before anything is written. Entries are ordered group by group, so the group with the lowest seed is A.
- Pool rule `knockoutPairing: 'adjacentGroups'` (one qualifier per group, 2/4/8... groups): the knockout's first round is A1–B1, C1–D1, ... Default `bySeed` is unchanged.
- Standings: a circular tie (A>B>C>A) used to feed an inconsistent pairwise comparator to the sort; head-to-head now counts wins against the whole tied group, so the next tiebreaker (set ratio, then game difference) decides. If those are all equal the order is arbitrary (`random`).
- Web wizard: in doubles every player is added on their own and waits in "Players without a team" until two are made a team; a group editor shows each group, with a random re-draw and a per-team move.

## Rules for phase 4 (claim and merge)

- Offer a claim only for a **verified** mobile (`AuthMethod{type:'mobile'}`);
  an unverified number must never unlock someone's history.
- The person accepts or declines per competition.
- Never tell an organizer whether a number has an account.
- Skip a competition where the person already has their own entry.
- Merge in one transaction (`guestPlayerIds` → `memberUserIds`), keep an audit
  record, delete nothing.

## Known gaps

- Guests have no photo: there is no way to upload one for a guest yet.
- A competition's groups are chosen when it is created (random or by hand) and cannot be redrawn or edited afterwards.
- A qualifying round needs a power-of-two number of qualifiers, and the main draw is drawn after it (not shown beforehand with "Qualifier" slots).
- No way to add or replace an entry after a competition is created (ladder and
  self-service join aside), or to delete a competition.
- A very large competition (about 30+ in one league) does not fit one readable
  image within phone canvas limits; the app says so and offers the PDF.
- Export and the phone share sheet were not tried on a real iOS or Android
  device (the share sheet was exercised with a stand-in), and `web/` has no
  test runner, so the export code has no automated tests.
- There is no cap on the number of entries; fixtures are inserted one by one,
  so very large leagues take long to create and to draw.
- Signing up (rather than logging in) from a shared page does not return to it.
- Entry names are snapshots; account deletion does not rewrite them.
- An organizer cannot see a private player's score that someone else wrote,
  including a report still waiting for confirmation (it shows as private).
- `protectedSeeding` (the bracket default) currently draws at random.
- `swiss` currently generates a full round robin.
- Group + knockout needs `numberOfGroups`; without it there is one group.
- Registered users can be put into a competition without their consent, and
  organizer-entered results reach their match history, feed and notifications.
- The organizer cannot award a walkover for a no-show; a result needs a score.
- Link-only hides a competition from discovery only: a registered
  participant's profile still links to it, guest names included, and the link
  itself opens without an account.
- Mobile numbers already stored on accounts are not rewritten; lookups fall
  back to the exact original text.
