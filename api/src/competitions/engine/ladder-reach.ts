/**
 * Pure "which rungs can this entry reach" computation — v2.3 §2.3
 * (`challengeReachUp`/`challengeReachDown`) and §13.3's free-to-challenge
 * list ("walk challengeReachUp/challengeReachDown from your rank, then
 * filter out anyone on leave unless leavePlayersCountTowardReach").
 *
 * `standings` is rank order, index 0 = rank 1. `onLeave(entryId)` decides
 * whether an entry currently blocks/counts toward the reach walk.
 */
export function reachableEntryIds(
  standings: string[],
  fromEntryId: string,
  reachUp: number,
  reachDown: number,
  leavePlayersCountTowardReach: boolean,
  onLeave: (entryId: string) => boolean,
): string[] {
  const fromIdx = standings.indexOf(fromEntryId);
  if (fromIdx === -1) return [];

  const result: string[] = [];

  // "Up" = better rank = lower index. Walk backward from fromIdx.
  let stepsTaken = 0;
  for (let i = fromIdx - 1; i >= 0 && stepsTaken < reachUp; i--) {
    const candidate = standings[i];
    const candidateOnLeave = onLeave(candidate);
    if (candidateOnLeave && !leavePlayersCountTowardReach) continue; // skip over, doesn't use up a rung
    if (!candidateOnLeave) result.push(candidate);
    stepsTaken++; // counts toward the budget whether skipped-but-counted or a real target
  }

  // "Down" = worse rank = higher index. Walk forward from fromIdx.
  stepsTaken = 0;
  for (
    let i = fromIdx + 1;
    i < standings.length && stepsTaken < reachDown;
    i++
  ) {
    const candidate = standings[i];
    const candidateOnLeave = onLeave(candidate);
    if (candidateOnLeave && !leavePlayersCountTowardReach) continue;
    if (!candidateOnLeave) result.push(candidate);
    stepsTaken++;
  }

  return result;
}
