# Rally — Social Graph & Ladder Rules Engine (v2.3 addendum)

> **Superseded 2026-07-30 (Phase 5 — Follow-Only Social Graph):** §1 below (Connection & Follow, the two-tier Connection-above-Follow visibility model) is no longer the shipped design. Connection was removed as a creatable feature by an explicit, informed product decision; an active/approved Follow alone now unlocks the same full profile payload an active Connection used to. Per this repo's own stated convention ("if this table conflicts with the actual repo state, trust the repo" — `CLAUDE.md`), **`CLAUDE.md`'s "Social Graph & Ladder Rules — v2.3" section and its "Phase 5 — Settings & Feature Additions: Follow-Only Social Graph" section are the authoritative current state**, not §1 below. §2 (Ladder Rules Engine) and §3 (Charter) are unaffected and still accurate. This file is left otherwise unedited as the historical record of the original two-tier design.

Extends *UX/UI System v2.0*, *Coach & Student Architecture v2.1*, and *Telegram Integration v2.2*. Two additions: (1) a formal **Connection/Follow** social graph — retroactively backing the "connections-only" privacy tier and the "My connections" feed chip that have existed since v1 without a real entity behind them; (2) the **Ladder Rules Engine** — every algorithmically load-bearing parameter an organizer must set, precisely typed, because (your words) these values drive the algorithm, not just the UI.

---

## 1. Connection & Follow — two relationships, not one

The Coach doc's `Relationship` entity was explicitly designed generic, predicting reuse ("this pattern Rally will need again — mentorship, captain↔member, training partners," v2.1 §4). This is that reuse moment for **Connection**. **Follow** is structurally different enough (one-directional, not a single record both sides consent to) that it gets its own lightweight entity rather than being forced into `Relationship`'s shape.

### 1.1 Connection — mutual, like LinkedIn/Facebook

```
Relationship { type: 'connection', parties: { a: userId, b: userId },
               status: requested → active → removed, requestedBy }
```

Reuses the exact `Relationship` entity from the Coach doc, new `type`. Request → the other person confirms or declines → `active`. Symmetric (no named roles, unlike coaching's coach/student). Unlike coaching, an active Connection is **not** private-by-default — being someone's connection isn't the sensitive case coach↔student was, so it shows plainly on both profiles (same reasoning already used for community Membership, Telegram doc §2.1).

**This is what finally backs:** the "My connections" scope chip on Home (present since the very first v1 draft, never backed by data) and Stage 6's "profile visibility: connections-only" setting.

### 1.2 Follow — asymmetric, like Instagram

```
Follow { follower: userId,
         followeeType: 'user' | 'community',
         followee: userId | communityId,
         status: 'pending' | 'active' }
```

A separate entity because its shape genuinely differs from `Relationship`: it's two independent one-directional edges, not one bidirectional record. Mechanics mirror Instagram exactly:

- **Target = public profile, or any community/club page → instant `active`.** Following a community's page is deliberately **lighter than Membership** (Telegram doc §2.1): it just surfaces their public posts/announcements in your feed. It grants no participation rights and never touches the community's `joinPolicy` — Membership stays the deeper relationship for people who actually want to play in their competitions.
- **Target = private profile → `pending`** until the profile owner confirms or declines, exactly like an Instagram private-account follow request.
- **"Follow back"** is just the followee independently creating the reverse edge — not a response *to* a request, the ordinary Instagram gesture.

### 1.3 What actually unlocks "the rest of the info" — two tiers, Connection above Follow

**Confirmed: Connection unlocks strictly more than Follow, not the same tier.** For a **private** profile:

| Relation | Unlocks |
|---|---|
| None | Basics only — name, photo, sports played, community memberships (already public per §2.1 of the Telegram doc — membership isn't sensitive) |
| Approved Follow | + recent activity (a taste of their feed — recent match results, highlights), mirroring what an Instagram follower sees |
| Active Connection | + full stats, complete match history, achievements — the deeper tier |

A Connection does **not** require also Following — it's the stronger relationship and stands on its own. **Public** profiles show everything to everyone regardless of either relationship, unaffected by this tiering.

---

## 2. The Ladder Rules Engine

Every parameter below is a **field on `LadderRules`**, attached to a competition's `format` config group (v2 §2.3) when its stage type is `ladder`. Each is annotated with which Competition Engine primitive (v2 §2.1: Stage · Fixture · ProgressionRule · StandingPolicy) it actually parameterizes — because the point of the engine was that these are *configuration*, not new code, and this table is the proof.

### 2.0 Match scoring format — how many games, how points are counted

This was under-specified in v2 §7 ("scoringSchemas[]... tennis: sets/games/TB variants") — worth making concrete now that you've asked directly. A competition's `scoring` config group (v2 §2.3) picks **one preset per sport**, applied to every match in it:

**Tennis** (`tennisScoringFormat`):
| Preset | Sets to win | Per-set format | 3rd-set / decider |
|---|---|---|---|
| Standard best-of-3 | 2 | 6 games, win by 2, 7-point tiebreak at 6-6 | full 3rd set |
| Best-of-3 with match tiebreak | 2 | same as above | **10-point match tiebreak instead of a 3rd set** — the most common club-ladder format, since it caps match length |
| Pro set | 1 | first to 8 (or 10) games, win by 2 | — |
| No-ad scoring | either of the above | deuce becomes sudden-death (next point wins) | shortens matches further |

**Padel** (`padelScoringFormat`): best-of-3 sets, 6 games/set, tiebreak at 6-6 — `goldenPoint: boolean` (sudden-death at deuce vs. traditional advantage scoring; golden point is now the more common club-league default).

**Pickleball** (`pickleballScoringFormat`): `pointsToWin: 11 | 15 | 21`, `winBy2: boolean` (almost always true), `gamesToWin: 1 | 2` (best-of-1 to 15/21 for casual play, or best-of-3 to 11 for more competitive formats — both real conventions).

Whichever preset is picked feeds directly into the score-report structured message's keypad (Stage 4) — the keypad's validation rules (what counts as a legal score) are generated from this config, not hardcoded per sport.

### 2.1 Eligibility & division

| Field | Type | Engine hook |
|---|---|---|
| `gender` | `men \| women \| mixed` | Division config (v2 §2.3) |
| `entryType` | `singles \| doubles` | Entry shape (SportConfig, v2 §7) |
| `capacity` | number | Stage config — max active entries |

### 2.2 Registration & seeding

| Field | Type | Notes |
|---|---|---|
| `entryFee` | amount + currency | Registration group (v2 §2.3) |
| `period` | `{ startDate, endDate }` or `{ cycleLengthDays, recurring }` | Scheduling group |
| `initialSeeding` | `randomDraw \| registrationOrder \| organizerManualSeed \| ratingBased` | Answers "does the ladder start with a draw, or by signup order?" — this is the ladder Stage's initialization rule |
| `lateJoinPolicy` | `appendToBottom \| insertByRating` | What happens to people who register after the ladder is already running |
| `registrationCutoff` | date, optional | Last day new entrants join this cycle |

### 2.3 Challenge mechanics — the core algorithm

| Field | Type | What it governs |
|---|---|---|
| `challengeResponseWindowHours` | number | **Confirmed: 24 hours.** How long the challenged player has to accept or decline before it auto-expires — this matches what the v1/v2 prototypes already showed as a countdown ("17h 42m remaining"); now it's a real, organizer-visible (if not organizer-editable-away-from-24) field rather than a hardcoded UI number. |
| `challengeReachUp` / `challengeReachDown` | number / number | How many rungs above/below you can challenge (classic ladders: down = 0, but kept configurable since you asked for both directions) |
| `leaveDaysPerCycle` | number | Vacation allowance |
| `leavePlayersCountTowardReach` | boolean | While someone's on leave, do they still occupy a counted rung (blocking reach past them), or does reach skip over them? |
| `maxRematchesPerPairPerCycle` | number | How many times the same two entries can face each other in one cycle |
| `allowConsecutiveRematches` | boolean | Can they play back-to-back, or must another opponent happen in between? |
| `maxConcurrentChallengesPerPlayer` | number | One open challenge at a time (typical) or several |
| `winnerCooldownHours` / `loserCooldownHours` | number / number | Delay before winner/loser can issue their next challenge — can differ (winners often get none, losers a recovery window) |
| `resultUpdateMode` | `swap \| cascade` | **The core StandingPolicy parameter.** `swap`: winner and loser simply exchange ranks, nobody else moves. `cascade`: winner takes the loser's exact rank, and everyone between the two old positions shifts down by one — the more common real-world ladder mechanic. This single field is the entire difference between two StandingPolicy behaviors; no new code either way. |

### 2.4 Match handling — accept, schedule, play, report

Answers your four follow-up questions directly; they turn out to share one mechanism rather than needing four separate policies:

| Field | Type | Answers |
|---|---|---|
| `matchDeadlineDaysAfterAccept` | number, default 10 | **«چند روز مهلت دارند بازی را برگزار کنند؟»** — the single overall window, starting at acceptance, covering BOTH agreeing on a time/place AND actually playing. There's deliberately no separate "scheduling deadline" — if two players can't agree on when/where, that's just the same failure mode as one side ghosting: nothing happened by the deadline. |
| `resultReportingWindowHours` | number, default 48 | **«تا چقدر بعد بازی باید نتیجه اعلام شود؟»** — after the match's scheduled time passes, how long either player has to submit the score (either side can report — Stage 4 — so one player can't suppress a loss by simply staying silent forever; if truly neither reports within this window, it falls through to `noShowPolicy` below, same as an unplayed match). |
| `noShowPolicy` | `forfeitToChallenger \| voidChallenge \| organizerReview` | **«اگر دو نفر موفق نشدند بازی کنند چه می‌شود؟»** — the single fallback for both failure modes above (no match happened by the deadline, or a match happened but nobody reported it). Default `organizerReview`: the organizer gets a flagged item, not an automatic forfeit — safer default until there's real data on how often this happens. |
| `declinePenalty` | `none \| cooldownPenalty \| rankingBlock`, + `maxDeclinesBeforePenalty` | Real ladders need a disincentive against endless declining/ducking — without one, a top player can simply never accept and never lose |

### 2.5 End of cycle

| Field | Type | Notes |
|---|---|---|
| `endOfCycleFormat` | `pureLadder \| topNKnockout` | **This validates the engine's own extensibility claim (v2 §2.2):** "ladder ends in a knockout among the top N" isn't a new format — it's literally `ladder stage → ProgressionRule: top N → bracket stage`, a composition the engine already supports. Nothing new gets built for this option to exist. |
| `topNKnockoutSize` | number, if applicable | |

### 2.6 Already covered elsewhere — not repeated here

Score disputes already route to the organizer via the `score_report` structured message's Dispute button (Stage 4) — no new mechanism needed.

### 2.7 Standard Ladder preset — so organizers don't face 20 cold fields

Per v2 §2.3's own principle ("presets make this humane"), every field above ships with a default; the organizer sees a filled-in "Standard Ladder" template and only edits what they want to change:

```
tennisScoringFormat: best-of-3 with match tiebreak
padelScoringFormat: best-of-3, goldenPoint: true
pickleballScoringFormat: pointsToWin 11, winBy2: true, gamesToWin: 3

challengeResponseWindowHours: 24  (confirmed)
challengeReachUp: 3          challengeReachDown: 0
leaveDaysPerCycle: 14         leavePlayersCountTowardReach: false
maxRematchesPerPairPerCycle: 2   allowConsecutiveRematches: false
maxConcurrentChallengesPerPlayer: 1
winnerCooldownHours: 0         loserCooldownHours: 48
resultUpdateMode: cascade  (confirmed)
matchDeadlineDaysAfterAccept: 10   resultReportingWindowHours: 48
noShowPolicy: organizerReview
declinePenalty: cooldownPenalty (maxDeclinesBeforePenalty: 3)
endOfCycleFormat: pureLadder
initialSeeding: randomDraw     lateJoinPolicy: appendToBottom
```

**Every value above is a default, not a lock** — the organizer can edit any field when configuring their competition (that's the entire point of a preset: sensible numbers pre-filled, nothing forced). The cooldown split (winner 0h / loser 48h) is now confirmed as the shipped default alongside everything else.

---

## 3. Charter (اساسنامه) generation & publishing

**New Activity type: `charterPublished`.** When an organizer finalizes a competition's configuration (the "Create competition" step, v2 §2.4's Configure sheet), the full config — including `LadderRules` where applicable — compiles into a formatted rules document, not raw JSON: sectioned prose under headers (Eligibility, Registration, Challenge Rules, Match Handling, End of Cycle…), rendered as a PDF.

This reuses the exact fan-out principle already established (Telegram doc §1/§5): one canonical data source (`CompetitionConfig`), multiple renderers — a **document** renderer joins the existing image renderer:

- **In-app:** appears on the competition page's existing **Info** tab (v2 §2.4 already reserved this slot).
- **Telegram:** attached as a pinned PDF document in the community's group (Telegram doc §2.2), alongside the membership-bridge pinned message (§2.3), with a short caption — "📋 {Competition} rules are set — read the full charter."
- **Language:** rendered in the community's `groupLanguage` (Telegram doc §2.2), consistent with every other group-facing artifact.

Roadmap placement: Stage 7 (backend) gets the `LadderRules` schema and the `charterPublished` Activity type alongside the rest of the Competition Engine tables; PDF rendering (likely the project's existing PDF-generation approach, templated from structured config data — not a screenshot, since it's a proper multi-page document) ships with Stage 8 alongside card generation, since both are Activity-Engine-triggered artifact renderers.

---

## 4. CLAUDE.md delta — append verbatim

```markdown
## Social Graph & Ladder Rules (v2.3 — docs/rally-social-graph-and-ladder-rules-v2.3.md)
- Connection reuses the generic Relationship entity (Coach doc v2.1) with
  type:'connection', parties:{a,b} (symmetric, no named roles). Mutual,
  request→confirm/decline→active. NOT private-by-default (unlike coaching)
  — shows plainly on both profiles. This is what backs Stage 6's
  "connections-only" visibility setting and the "My connections" Home
  feed chip — wire them to this real entity, they were placeholders before.
- Follow is a SEPARATE entity (asymmetric — two one-directional edges, not
  one shared record): { follower, followeeType:'user'|'community', followee,
  status:'pending'|'active' }. Public target / any community page → instant
  active. Private profile → pending until owner confirms. "Follow back" =
  independent reverse edge, not a response to a request. Following a
  community page is LIGHTER than Membership — no participation rights,
  doesn't touch joinPolicy.
- Visibility is TWO-TIER on a private profile, Connection strictly above
  Follow: none→basics only; approved Follow→+recent activity; active
  Connection→+full stats/history/achievements. Connection doesn't require
  also Following. Public profiles unaffected, show everything to everyone.
- Match scoring format is now concrete (doc §2.0): tennisScoringFormat
  (best-of-3 / match-tiebreak / pro-set / no-ad), padelScoringFormat
  (+goldenPoint), pickleballScoringFormat (pointsToWin/winBy2/gamesToWin).
  Feeds the Stage 4 score-report keypad's validation — generate rules
  from this config, never hardcode per sport.
- LadderRules is a field set on a competition's format config (only when
  stage type = ladder) — see full schema in the doc §2. Every field maps
  to an existing engine primitive (Stage/ProgressionRule/StandingPolicy) —
  NO new engine code for any of these options, including resultUpdateMode
  (CONFIRMED: cascade default) and endOfCycleFormat (pureLadder|
  topNKnockout, the latter being pure composition: ladder stage → top-N
  rule → bracket stage). challengeResponseWindowHours CONFIRMED: 24h.
  matchDeadlineDaysAfterAccept (default 10) is ONE combined window for
  both "agreeing on time/place" and "playing" — don't build two separate
  deadlines. resultReportingWindowHours (default 48h, after the match)
  and matchDeadlineDaysAfterAccept both fall through to the SAME
  noShowPolicy — don't build separate policies per failure mode.
  Ship with the "Standard Ladder" preset (§2.7) pre-filled; organizer edits
  only what they want to change — never present 20 blank fields.
  GENERAL RULE: every numeric/enum default in LadderRules (and any future
  format's rules) is Claude's proposed sensible number, ALWAYS editable
  by the organizer in the Configure sheet — never hardcode a value as
  fixed/non-editable just because it has a sane default.
- charterPublished is a new Activity type (Telegram doc §1): renders the
  full competition config as a formatted PDF, not raw JSON. Two renderers:
  in-app Info tab, and a pinned Telegram document in the community's group
  (in groupLanguage). Same one-Activity-many-renderers principle as cards.
- Stage placement: LadderRules schema + charterPublished type → Stage 7
  (backend, with the rest of the Competition Engine tables) · PDF
  rendering → Stage 8 (alongside card generation — both are Activity-
  triggered artifact renderers).
```

---

## 5. Open questions — none remaining

Resolved: `resultUpdateMode` (**cascade**), `challengeResponseWindowHours` (**24h**), Connection-above-Follow visibility tiering, match scoring format (§2.0), and the cooldown split (winner 0h / loser 48h) — confirmed as the shipped default, with every field in the Standard Ladder preset editable by the organizer, never hardcoded. Stage 7 can proceed without further product decisions blocking it.
