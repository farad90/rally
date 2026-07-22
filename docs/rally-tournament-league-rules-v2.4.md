# Rally — Tournament, League, Box & Team Rules Engine (v2.4 addendum)

Extends *Social Graph & Ladder Rules Engine v2.3*. That doc covered Ladder; this covers everything else in the format catalog (v2 §2.2): the bracket family, the pool family, League, Box League, Team Competitions, Mini Tournament, Challenge Series, and Custom. Same discipline as v2.3: every field maps to an existing engine primitive (Stage · Fixture · ProgressionRule · StandingPolicy, v2 §2.1) — nothing here is new engine code, only configuration. Defaults are mine to propose; every one is organizer-editable, per your standing instruction — I won't re-litigate that per field below.

---

## 1. Shared across every format (including Ladder — one correction)

**Correction to v2.3:** Match Scoring Format (v2.3 §2.0 — tennis/padel/pickleball presets) was written during the Ladder discussion but was never actually ladder-specific. It belongs here, at the shared level — every format picks a scoring preset the same way. No change to its content, just where it lives conceptually.

Two more fields generalize beyond Ladder's challenge-specific versions, because "someone doesn't show up" and "nobody reports the score" happen in brackets and leagues too, not just ladders:

| Field | Type | Default | Notes |
|---|---|---|---|
| `walkoverPolicy` | `opponentAdvances \| organizerReview` | `opponentAdvances` | The scheduled-fixture equivalent of Ladder's `noShowPolicy` — standard tournament convention: a no-show forfeits the fixture outright, since (unlike a ladder challenge) the fixture was organizer-scheduled, not player-arranged |
| `resultReportingWindowHours` | number | 48 | Same field as v2.3 §2.4, reused as-is |

Registration, scheduling, venues/courts, officials, and statistics stay exactly as specified in v2 §2.3's ten config groups for all formats — not repeated per format below.

---

## 2. Bracket family — Single Elim, Double Elim, Compass, Consolation, Feed-in

All five share one base field set (Single Elimination's), then each adds a small, specific delta — mirroring v2 §2.2's own decomposition table.

### 2.1 Base (Single Elimination)

| Field | Type | Default |
|---|---|---|
| `drawSize` | number (power of 2) | auto from registered entries, next power of 2 |
| `byePolicy` | `topSeedsFirst \| random` | `topSeedsFirst` — byes go to protected seeds before anyone else |
| `seedingMethod` | `randomDraw \| ratingBased \| organizerManualSeed \| protectedSeeding` | `protectedSeeding` |
| `numberOfProtectedSeeds` | number | 4 (top 4 kept apart until the semifinals) |
| `consolationMatch` | boolean (3rd-place playoff) | `false` |
| `matchDeadlinePerRoundDays` | number | 3 — keeps a bracket moving instead of stalling on one slow match |

### 2.2 Double Elimination — adds one field

| Field | Type | Default |
|---|---|---|
| `bracketResetOnFinal` | boolean | `false` — if the lower-bracket finalist beats the unbeaten upper-bracket finalist, a single grand final decides it (simpler); `true` gives them a second "reset" match, the fuller double-elim guarantee |

Everything else (loser routes to the lower bracket) is structural — a `ProgressionRule`, not something an organizer sets.

### 2.3 Compass Draw — adds one field

| Field | Type | Default |
|---|---|---|
| `compassDirections` | subset of `East, West, North, South` | `[East, West]` — a two-direction compass (main + one consolation arm) is the common case; full four-direction is opt-in |

Each active direction is its own bracket with the base fields (2.1) applied.

### 2.4 Consolation Draw — adds one field

| Field | Type | Default |
|---|---|---|
| `consolationEntryRounds` | array of round numbers | `[1]` — only round-1 losers feed into the consolation bracket |

### 2.5 Feed-in Draw — adds one field (supersedes 2.4's when both would apply)

| Field | Type | Default |
|---|---|---|
| `feedInRounds` | array of round numbers | `[1, 2]` — round-1 AND round-2 losers feed in, staggered, matching v2's own worked example |

---

## 3. Pool family — Round Robin, Group + Knockout, Swiss

### 3.1 Base (Round Robin)

| Field | Type | Default |
|---|---|---|
| `legs` | `single \| double` | `single` — double = play everyone home/away |
| `pointsPerWin` / `pointsPerLoss` | number / number | 1 / 0 (racket sports rarely draw, so no draw value needed by default) |
| `tiebreakerOrder` | ordered list | `[headToHead, setRatio, gameRatio, random]` — the sequence used to break standings ties, applied in order until one resolves it |

### 3.2 Group Stage + Knockout — combines 3.1 + 2.1, adds two fields

| Field | Type | Default |
|---|---|---|
| `numberOfGroups` | number | auto from capacity, targeting 4 players per group |
| `advancingPerGroup` | number | 2 — the `top-k` parameter on the ProgressionRule that feeds the knockout stage (v2 §2.2's own worked example) |
| `crossGroupSeeding` | `avoidSameGroupEarly \| straightSeeded` | `avoidSameGroupEarly` — group A's #1 meets group B's #2 and vice versa, so group-mates can't meet again until the final |

Knockout phase uses the base bracket fields (2.1).

### 3.3 Swiss — adds three fields

| Field | Type | Default |
|---|---|---|
| `numberOfRounds` | number | auto: `ceil(log2(entries))`, organizer override allowed |
| `byeHandling` | `lowestUnpairedRanked \| random` | `lowestUnpairedRanked` (standard Swiss convention for odd fields) |
| `tiebreakerOrder` | ordered list | `[buchholz, headToHead, random]` — Buchholz (sum of your opponents' scores) is the standard Swiss tiebreaker, distinct from Round Robin's set/game-ratio approach because Swiss opponents aren't shared the same way |

Pairing itself (avoid rematches, pair by current score) is structural to the `swiss` Stage type — not a field, per v2 §2.1.

---

## 4. League & Box League

### 4.1 League (season)

Reuses Round Robin's fields (3.1) for the points/tiebreaker mechanics, plus season-scheduling fields:

| Field | Type | Default |
|---|---|---|
| `seasonStartDate` / `seasonEndDate` | date / date | organizer-set, required |
| `matchdaysPerWeek` | number | 1 |
| `autoGenerateSchedule` | boolean | `true` — the engine proposes the full matchday calendar over the venue/court resources from registration/scheduling config; organizer can hand-edit after |
| `restPeriods` | array of date ranges, optional | none by default — for holiday breaks etc. |

### 4.2 Box League

Reuses Round Robin's fields (3.1) for **within-box** play, plus:

| Field | Type | Default |
|---|---|---|
| `boxSize` | number | 4 |
| `numberOfBoxes` | number | auto from capacity ÷ boxSize |
| `cycleLengthDays` | number | 21 (three weeks per box cycle) |
| `promoteCount` / `relegateCount` | number / number | 1 / 1 — top N of each box move up, bottom N move down at cycle end |

---

## 5. Team Competition

| Field | Type | Default |
|---|---|---|
| `teamSize` | number | sport-dependent minimum to field a full tie (e.g. 4 for the rubber set below) |
| `rubbers` | array `{ type: singles\|doubles, count }` | `[{singles, 2}, {doubles, 1}]` — the classic 2-singles-plus-1-doubles tie, matching v2's own example |
| `rubberOrder` | `fixed \| captainsChoice` | `fixed` (singles played before doubles) |
| `tieDecisionRule` | `mostRubbersWon \| aggregateSets \| aggregateGames` | `mostRubbersWon` — simplest, most legible on a shared TieSheetView |
| `substitutionPolicy` | `notAllowed \| betweenRubbersOnly` | `betweenRubbersOnly` |

`rubbers` doubles as the Sport Config's team-entry shape (v2 §7) made concrete per competition — a padel or pickleball club could run an all-doubles tie by setting `[{doubles, 3}]`, no new code either way.

---

## 6. Mini Tournament & Challenge Series — deliberately zero new fields

**Mini Tournament** is a *preset*, not a format with its own rules: it's Single Elimination or Round Robin (organizer's pick) with `drawSize` fixed to 4/8/16, `matchDeadlinePerRoundDays` shortened for same-day play, and the scoring preset auto-set to a fast format (pro-set / no-ad, §1). No field exists here that isn't already in §2.1 or §3.1 with different starting values — this is the extensibility claim (v2 §2.2) holding up under a second, independent example.

**Challenge Series** reuses essentially all of Ladder's rules (v2.3 §2.2–2.4: seeding, reach, leave, rematches, cooldowns, decline penalty, challenge response window) **except** `resultUpdateMode` (swap/cascade) is replaced by a cumulative `StandingPolicy`:

| Field | Type | Default |
|---|---|---|
| `pointsPerWin` / `pointsPerLoss` | number / number | 3 / 0 |

Everything else about Challenge Series is Ladder's rule set verbatim — another reuse, not a new design.

---

## 7. Custom — no fixed field set, by design

Custom formats don't get a rules form at all — the organizer composes stages and progression rules directly (the stage-composition UI already sketched in the Competition Formats prototype: `Pool ×2 → top-2 → Bracket → losers → Consolation`). The "rules" *are* the graph. Any field from §§1–6 can still be attached to whichever stage type appears in a custom composition — a custom format containing a pool stage still uses `tiebreakerOrder` from §3.1, for instance — so nothing here is wasted even when an organizer builds something bespoke.

---

## 8. CLAUDE.md delta — append verbatim

```markdown
## Tournament/League/Box/Team Rules (v2.4 — docs/rally-tournament-league-rules-v2.4.md)
- Match Scoring Format (v2.3 §2.0) is SHARED across every format, not
  ladder-specific — it was introduced during the Ladder discussion but
  belongs to the shared CompetitionConfig groups (v2 §2.3).
- walkoverPolicy (default: opponentAdvances) and resultReportingWindowHours
  (default 48h, same field as Ladder's) are SHARED fields for any format
  with organizer-scheduled fixtures (i.e. everything except Ladder/
  Challenge Series, which use noShowPolicy/declinePenalty instead because
  their fixtures are player-arranged via open challenges).
- Bracket family (Single/Double Elim, Compass, Consolation, Feed-in) all
  extend ONE base field set (§2.1: drawSize, byePolicy, seedingMethod,
  numberOfProtectedSeeds, consolationMatch, matchDeadlinePerRoundDays).
  Each variant adds 1 field ONLY: bracketResetOnFinal (double-elim),
  compassDirections (compass), consolationEntryRounds (consolation),
  feedInRounds (feed-in). Do not duplicate the base set per variant.
- Pool family (Round Robin, Group+Knockout, Swiss) extend Round Robin's
  base (§3.1: legs, pointsPerWin/Loss, tiebreakerOrder). Group+Knockout =
  base + numberOfGroups/advancingPerGroup/crossGroupSeeding + the bracket
  base fields for its knockout phase. Swiss adds numberOfRounds/
  byeHandling/its own tiebreakerOrder (Buchholz, not set/game ratio).
- League and Box League both reuse Round Robin's points/tiebreaker fields
  for actual match standings; League adds season-scheduling fields, Box
  League adds boxSize/numberOfBoxes/cycleLengthDays/promote-relegate counts.
- Team Competition: rubbers array { type: singles|doubles, count } IS the
  SportConfig team-entry shape made concrete per competition (default
  2 singles + 1 doubles) — changing sport/format never needs new code,
  just a different rubbers array.
- Mini Tournament and Challenge Series are PRESETS/REUSES with ZERO new
  fields — Mini Tournament = Single Elim/Round Robin with different
  starting values; Challenge Series = Ladder's rules minus
  resultUpdateMode plus pointsPerWin/pointsPerLoss. Do not build separate
  config forms for either.
- Custom has NO fixed rules form — organizer composes the stage graph
  directly; any field from this doc still attaches per stage type used.
- All defaults above are Claude's proposed numbers, ALWAYS organizer-
  editable — same standing rule as v2.3.
```
