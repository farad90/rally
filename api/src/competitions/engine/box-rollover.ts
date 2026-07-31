/**
 * Pure Box League promote/relegate math — no I/O, fully unit-testable.
 * v2.4 §4.2: top `promoteCount` of each non-top box moves up one box,
 * bottom `relegateCount` of each non-bottom box moves down one box,
 * everyone else stays. Boxes are ordered top-to-bottom, index 0 = top box.
 */
export interface BoxRolloverResult {
  /** nextBoxMembers[i] = every entry id that belongs in box i next cycle. */
  nextBoxMembers: string[][];
  /** promotedOutOf[i] = entries that left box i upward this cycle. */
  promotedOutOf: string[][];
  /** relegatedOutOf[i] = entries that left box i downward this cycle. */
  relegatedOutOf: string[][];
  /** stayedIn[i] = entries that stayed in box i. */
  stayedIn: string[][];
}

/**
 * `boxStandings[i]` is box i's entry ids in rank order (best/rank-1
 * first). Top box (i=0) has no promotion target — promotees stay put.
 * Bottom box has no relegation target — relegatees stay put. If a box is
 * too small for both `promoteCount` and `relegateCount` to apply without
 * overlap, promotion is taken first and relegation is capped to what's
 * left (a box smaller than promoteCount + relegateCount degrades
 * gracefully rather than double-counting the same entry).
 */
export function computeBoxRollover(
  boxStandings: string[][],
  promoteCount: number,
  relegateCount: number,
): BoxRolloverResult {
  const n = boxStandings.length;
  const promotedOutOf: string[][] = Array.from({ length: n }, () => []);
  const relegatedOutOf: string[][] = Array.from({ length: n }, () => []);
  const stayedIn: string[][] = Array.from({ length: n }, () => []);
  const incoming: string[][] = Array.from({ length: n }, () => []);

  for (let i = 0; i < n; i++) {
    const ids = boxStandings[i];
    const actualPromote = i > 0 ? Math.min(promoteCount, ids.length) : 0;
    const promoted = ids.slice(0, actualPromote);
    const remaining = ids.slice(actualPromote);
    const actualRelegate =
      i < n - 1 ? Math.min(relegateCount, remaining.length) : 0;
    const relegated =
      actualRelegate > 0
        ? remaining.slice(remaining.length - actualRelegate)
        : [];
    const stay =
      actualRelegate > 0
        ? remaining.slice(0, remaining.length - actualRelegate)
        : remaining;

    promotedOutOf[i] = promoted;
    relegatedOutOf[i] = relegated;
    stayedIn[i] = stay;
    if (promoted.length > 0) incoming[i - 1].push(...promoted);
    if (relegated.length > 0) incoming[i + 1].push(...relegated);
  }

  const nextBoxMembers = Array.from({ length: n }, (_, i) => [
    ...stayedIn[i],
    ...incoming[i],
  ]);

  return { nextBoxMembers, promotedOutOf, relegatedOutOf, stayedIn };
}
