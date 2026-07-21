/**
 * Pure bracket math — no I/O, fully unit-testable. Standard single-
 * elimination seeding (the "reflection"/"standard bracket" method used by
 * every real tournament: seed 1 vs. last, seed 2 vs. second-last, etc.,
 * recursively split so top seeds can only meet in later rounds).
 */
export interface SeededSlot {
  seed: number; // 1-indexed seed position within the draw
  entryId: string | null; // null = bye
}

export interface RoundPairing {
  round: number;
  slotA: SeededSlot;
  slotB: SeededSlot;
}

export function nextPowerOfTwo(n: number): number {
  if (n <= 1) return 1;
  return 2 ** Math.ceil(Math.log2(n));
}

/**
 * Standard bracket seed order for a draw of `size` (power of 2) — the
 * sequence of seed numbers as they appear left-to-right in the draw, so
 * that seed 1 and seed 2 can only meet in the final, seeds 1-4 can only
 * meet from the semifinals on, etc.
 */
export function standardSeedOrder(size: number): number[] {
  if (size <= 1) return [1];
  let order = [1, 2];
  while (order.length < size) {
    const next: number[] = [];
    const total = order.length * 2;
    for (const seed of order) {
      next.push(seed, total + 1 - seed);
    }
    order = next;
  }
  return order;
}

/**
 * Builds round-1 pairings for `entries` (already ordered by seed, best
 * first) into a draw of `drawSize`. Byes are placed against the top seeds
 * first (byePolicy: 'topSeedsFirst') or randomly.
 */
export function buildFirstRoundPairings(
  entries: string[],
  drawSize: number,
  byePolicy: 'topSeedsFirst' | 'random' = 'topSeedsFirst',
): RoundPairing[] {
  const seedOrder = standardSeedOrder(drawSize);
  const n = entries.length;

  // Decide which SEED NUMBERS (1..drawSize) get a real entry vs. a bye.
  // 'topSeedsFirst': seeds 1..n are real, seeds n+1..drawSize are byes —
  // because standardSeedOrder always pairs low seeds against the highest
  // (worst) seed numbers first, this naturally hands byes to the top
  // seeds' round-1 opponents, i.e. the top seeds themselves advance free.
  let realSeedNumbers: number[];
  if (byePolicy === 'topSeedsFirst') {
    realSeedNumbers = Array.from({ length: n }, (_, i) => i + 1);
  } else {
    const allSeeds = Array.from({ length: drawSize }, (_, i) => i + 1);
    for (let i = allSeeds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [allSeeds[i], allSeeds[j]] = [allSeeds[j], allSeeds[i]];
    }
    realSeedNumbers = allSeeds.slice(0, n);
  }

  // Entries are already ordered best-first — assign them to the real seed
  // numbers in increasing order (seed 1 = best entry among the real seeds).
  const sortedRealSeeds = [...realSeedNumbers].sort((a, b) => a - b);
  const entryForSeed = new Map<number, string>();
  sortedRealSeeds.forEach((seed, index) =>
    entryForSeed.set(seed, entries[index]),
  );

  const positionForSeed = new Map<number, number>();
  seedOrder.forEach((seed, position) => positionForSeed.set(seed, position));

  const slots: (string | null)[] = new Array<string | null>(drawSize).fill(
    null,
  );
  for (let seed = 1; seed <= drawSize; seed++) {
    slots[positionForSeed.get(seed)!] = entryForSeed.get(seed) ?? null;
  }

  const pairings: RoundPairing[] = [];
  for (let i = 0; i < drawSize; i += 2) {
    pairings.push({
      round: 1,
      slotA: { seed: seedOrder[i], entryId: slots[i] },
      slotB: { seed: seedOrder[i + 1], entryId: slots[i + 1] },
    });
  }
  return pairings;
}

export function totalRounds(drawSize: number): number {
  return Math.round(Math.log2(drawSize));
}

/** Which (round, slot) a round-`round` match-`matchIndex` winner feeds into. */
export function nextSlot(matchIndex: number): {
  nextMatchIndex: number;
  slot: 'A' | 'B';
} {
  return {
    nextMatchIndex: Math.floor(matchIndex / 2),
    slot: matchIndex % 2 === 0 ? 'A' : 'B',
  };
}
