/** Pure round-robin scheduling (circle method) and group assignment — no I/O. */
export interface RoundRobinPairing {
  round: number;
  entryAId: string;
  entryBId: string;
}

/** All pairwise fixtures, organized into rounds via the circle method. `legs: 'double'` mirrors every fixture with entries reversed (a home/away leg). */
export function buildRoundRobinPairings(
  entryIds: string[],
  legs: 'single' | 'double' = 'single',
): RoundRobinPairing[] {
  const ids = [...entryIds];
  const hasBye = ids.length % 2 !== 0;
  if (hasBye) ids.push('__bye__');

  const n = ids.length;
  const rounds = n - 1;
  const half = n / 2;
  const pairings: RoundRobinPairing[] = [];

  const arr = [...ids];
  for (let round = 0; round < rounds; round++) {
    for (let i = 0; i < half; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a !== '__bye__' && b !== '__bye__') {
        pairings.push({ round: round + 1, entryAId: a, entryBId: b });
      }
    }
    // Rotate all but the first element.
    arr.splice(1, 0, arr.pop()!);
  }

  if (legs === 'double') {
    const reverseLegs = pairings.map((p) => ({
      round: p.round + rounds,
      entryAId: p.entryBId,
      entryBId: p.entryAId,
    }));
    return [...pairings, ...reverseLegs];
  }
  return pairings;
}

/**
 * Snake-draft group assignment (a reasonable, defensible realization of
 * `crossGroupSeeding: 'avoidSameGroupEarly'`, v2.4 §3.2): seed 1 -> group A,
 * seed 2 -> group B, ..., then reverses direction each pass so consecutive
 * seeds don't cluster in one group and rated pairs meet as late as possible.
 */
export function assignGroups(
  seededEntryIds: string[],
  numberOfGroups: number,
): string[][] {
  const groups: string[][] = Array.from({ length: numberOfGroups }, () => []);
  let groupIndex = 0;
  let direction = 1;
  for (const id of seededEntryIds) {
    groups[groupIndex].push(id);
    if (
      groupIndex + direction >= numberOfGroups ||
      groupIndex + direction < 0
    ) {
      direction *= -1;
    } else {
      groupIndex += direction;
    }
  }
  return groups;
}
