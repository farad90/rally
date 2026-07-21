/**
 * Ladder StandingPolicy — v2.3 §2.3's `resultUpdateMode`. Pure function:
 * takes the current rank order (best/rank-1 first) and returns the new
 * order. `swap`: winner and loser simply exchange ranks, nobody else moves.
 * `cascade`: winner takes the loser's exact rank, everyone strictly
 * between the two old positions shifts down (toward a worse rank) by one.
 */
export function applyLadderResult(
  standings: string[], // entryIds ordered by rank, index 0 = rank 1
  winnerEntryId: string,
  loserEntryId: string,
  mode: 'swap' | 'cascade',
): string[] {
  const winnerIdx = standings.indexOf(winnerEntryId);
  const loserIdx = standings.indexOf(loserEntryId);
  if (winnerIdx === -1 || loserIdx === -1) {
    throw new Error(
      'Both entries must be present in the standings to apply a result',
    );
  }
  // Winner already outranks loser (upset-proof no-op) or they're the same —
  // nothing to do either way.
  if (winnerIdx <= loserIdx) return standings;

  const next = [...standings];
  if (mode === 'swap') {
    next[winnerIdx] = loserEntryId;
    next[loserIdx] = winnerEntryId;
    return next;
  }

  // cascade: remove winner from its old (worse) position, insert it at the
  // loser's old (better) position; everyone from loserIdx..winnerIdx-1
  // shifts down by one.
  next.splice(winnerIdx, 1);
  next.splice(loserIdx, 0, winnerEntryId);
  return next;
}
