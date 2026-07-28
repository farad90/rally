/**
 * Pure "backdraw" bracket math — no I/O, fully unit-testable. Shared by
 * three bracket-family variants that are structurally the same primitive
 * at different configurations (v2.4 §2.2/§2.4/§2.5), per Stage 8.8's
 * unification: a bracket seeded from a winners bracket's losers, entering
 * at one or more configured round numbers, staggered when there's more
 * than one:
 *
 *  - Double Elimination's losers bracket: every winners round (1..W) is a
 *    feed source — the classic full double-elim losers bracket.
 *  - Feed-in Draw: `feedInRounds` (default [1,2]) as the feed set.
 *  - Consolation Draw: `consolationEntryRounds` (default [1]) as the feed
 *    set — the degenerate single-feed-round case, which reduces to one
 *    plain bracket with no staggering.
 *
 * Construction: entrants from a feed round either (a) start the backdraw,
 * paired against each other ('initial'), or (b) meet the current backdraw
 * survivors ('drop') once those survivors have been consolidated down
 * ('consolidation') to match the new entrant count. This one algorithm,
 * verified against the well-known standard 8-team double-elim losers
 * bracket shape (match counts 2,2,1,1 across 4 rounds), produces all three
 * variants' shapes correctly depending only on which rounds are configured
 * as feed sources.
 */
import { nextSlot } from './bracket-seeding';

export type BackdrawRoundKind = 'initial' | 'drop' | 'consolidation';

export interface BackdrawRound {
  round: number; // 1-indexed, sequential within this backdraw
  matches: number;
  kind: BackdrawRoundKind;
  /** Winners-bracket round whose losers enter this round. Set for
   *  'initial'/'drop', null for 'consolidation' (no new entrants). */
  feedsFromWinnersRound: number | null;
}

export interface BackdrawEntryPoint {
  round: number;
  matchIndex: number; // 0-indexed within that round, draw order
  slot: 'A' | 'B';
}

/**
 * Static shape of a backdraw for a winners bracket of `drawSize` with the
 * given set of feed rounds (1-indexed winners rounds, duplicates/out-of-
 * range values ignored). Independent of actual match results — the same
 * shape existing round-2+ winners-bracket shells are pre-created from
 * (v2 §2.1's own bye-shell pattern), just for the backdraw side.
 */
export function buildBackdrawShape(
  drawSize: number,
  feedRounds: number[],
): BackdrawRound[] {
  const totalWinnersRounds = Math.round(Math.log2(drawSize));
  const winnersRoundMatches = (round: number) => drawSize / 2 ** round;
  const feeds = [...new Set(feedRounds)]
    .filter((r) => r >= 1 && r <= totalWinnersRounds)
    .sort((a, b) => a - b);

  const rounds: BackdrawRound[] = [];
  let survivors = 0;
  let started = false;

  for (const feedRound of feeds) {
    const entrants = winnersRoundMatches(feedRound);
    if (!started) {
      started = true;
      if (entrants <= 1) {
        // A lone entrant (e.g. a feed round configured to be the winners
        // final) has no one to pair against yet — auto-survives to meet
        // the next feed round (or becomes the backdraw's sole entrant,
        // handled by the tail-consolidation loop below, which no-ops for
        // survivors <= 1).
        survivors = entrants;
        continue;
      }
      rounds.push({
        round: rounds.length + 1,
        matches: entrants / 2,
        kind: 'initial',
        feedsFromWinnersRound: feedRound,
      });
      survivors = entrants / 2;
      continue;
    }

    // Consolidate existing survivors down to meet the new entrant count —
    // always lands exactly on `entrants` since every quantity involved is
    // a power of two derived from `drawSize`.
    while (survivors > entrants) {
      rounds.push({
        round: rounds.length + 1,
        matches: survivors / 2,
        kind: 'consolidation',
        feedsFromWinnersRound: null,
      });
      survivors = survivors / 2;
    }

    rounds.push({
      round: rounds.length + 1,
      matches: entrants,
      kind: 'drop',
      feedsFromWinnersRound: feedRound,
    });
    survivors = entrants;
  }

  // Tail consolidation down to a single backdraw champion.
  while (survivors > 1) {
    rounds.push({
      round: rounds.length + 1,
      matches: survivors / 2,
      kind: 'consolidation',
      feedsFromWinnersRound: null,
    });
    survivors = survivors / 2;
  }

  return rounds;
}

/**
 * Where the loser of winners-bracket round `winnersRound`, match
 * `winnersMatchIndex` (0-indexed, draw order) enters the backdraw. Returns
 * null if that winners round isn't configured as a feed source.
 */
export function backdrawEntryFor(
  shape: BackdrawRound[],
  winnersRound: number,
  winnersMatchIndex: number,
): BackdrawEntryPoint | null {
  const round = shape.find((r) => r.feedsFromWinnersRound === winnersRound);
  if (!round) return null;
  if (round.kind === 'initial') {
    const { nextMatchIndex, slot } = nextSlot(winnersMatchIndex);
    return { round: round.round, matchIndex: nextMatchIndex, slot };
  }
  // 'drop' round: the new entrant always meets a survivor already placed
  // in slot A, at the same index (drop rounds always have exactly as many
  // matches as their feeding winners round, by construction).
  return { round: round.round, matchIndex: winnersMatchIndex, slot: 'B' };
}

/**
 * Where the winner of backdraw round `round`, match `matchIndex` advances
 * to. Returns null if `round` was the backdraw's final round (its winner
 * is the backdraw champion — no further routing).
 */
export function backdrawNextSlot(
  shape: BackdrawRound[],
  round: number,
  matchIndex: number,
): BackdrawEntryPoint | null {
  const idx = shape.findIndex((r) => r.round === round);
  if (idx === -1 || idx === shape.length - 1) return null;
  const next = shape[idx + 1];
  if (next.kind === 'drop') {
    // Survivor lands in slot A of the drop round at the same index (see
    // backdrawEntryFor's note on drop-round sizing).
    return { round: next.round, matchIndex, slot: 'A' };
  }
  // 'consolidation' ahead — standard halving, same shape as the winners
  // bracket's own round-to-round advancement.
  const { nextMatchIndex, slot } = nextSlot(matchIndex);
  return { round: next.round, matchIndex: nextMatchIndex, slot };
}

/** The backdraw's final round number, or null for an empty shape (no feed rounds configured / all degenerate). */
export function backdrawFinalRound(shape: BackdrawRound[]): number | null {
  return shape.length ? shape[shape.length - 1].round : null;
}
