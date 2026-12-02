import { nextPowerOfTwo, standardSeedOrder } from './bracket-seeding';

/**
 * Seed order for the knockout drawn from a group stage. `groups` are each
 * group's qualifiers, best first. Every group winner is seeded above every
 * runner-up (so byes go to winners), and two qualifiers of the same group
 * are kept apart in the first round wherever a swap allows it.
 */
export function seedGroupQualifiers(groups: string[][]): string[] {
  const seeded: string[] = [];
  const depth = Math.max(0, ...groups.map((g) => g.length));
  for (let place = 0; place < depth; place++) {
    for (const group of groups) {
      if (group[place]) seeded.push(group[place]);
    }
  }
  const groupOf = new Map(
    groups.flatMap((group, i) => group.map((id) => [id, i] as const)),
  );

  const order = standardSeedOrder(nextPowerOfTwo(seeded.length));
  const pairs: [number, number][] = [];
  for (let i = 0; i + 1 < order.length; i += 2) {
    const a = order[i] - 1;
    const b = order[i + 1] - 1;
    if (a < seeded.length && b < seeded.length) {
      pairs.push(a < b ? [a, b] : [b, a]);
    }
  }
  const clashes = () =>
    pairs.filter(([a, b]) => groupOf.get(seeded[a]) === groupOf.get(seeded[b]))
      .length;
  const swap = (a: number, b: number) => {
    [seeded[a], seeded[b]] = [seeded[b], seeded[a]];
  };

  // Winners keep their places; only the others are moved.
  for (const [a, b] of pairs) {
    if (groupOf.get(seeded[a]) !== groupOf.get(seeded[b])) continue;
    for (let t = groups.length; t < seeded.length; t++) {
      if (t === b) continue;
      const before = clashes();
      swap(b, t);
      if (clashes() < before) break;
      swap(b, t);
    }
  }
  return seeded;
}

/**
 * Seed order for a knockout where neighbouring groups' winners meet first:
 * `winners` are the group winners in group order (A, B, C, D, ...), and the
 * first round is A-B, C-D, ... Returns the list in SEED order (what the
 * bracket builder expects): the draw's slot `i` holds `winners[i]`, and a
 * slot's seed is `standardSeedOrder(size)[i]`.
 *
 * Needs a power-of-two number of winners (a draw with byes has no neighbour
 * to pair a bye-holder with).
 */
export function seedAdjacentGroupWinners(winners: string[]): string[] {
  const size = winners.length;
  if (size < 2 || size !== nextPowerOfTwo(size)) {
    throw new Error('adjacentGroups needs 2, 4, 8, ... group winners');
  }
  const seeded = new Array<string>(size);
  standardSeedOrder(size).forEach((seed, slot) => {
    seeded[seed - 1] = winners[slot];
  });
  return seeded;
}
