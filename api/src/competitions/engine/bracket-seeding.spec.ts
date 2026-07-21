import {
  buildFirstRoundPairings,
  nextPowerOfTwo,
  nextSlot,
  standardSeedOrder,
  totalRounds,
} from './bracket-seeding';

describe('nextPowerOfTwo', () => {
  it.each([
    [1, 1],
    [2, 2],
    [3, 4],
    [4, 4],
    [5, 8],
    [8, 8],
    [9, 16],
    [16, 16],
  ])('%i -> %i', (n, expected) => {
    expect(nextPowerOfTwo(n)).toBe(expected);
  });
});

describe('standardSeedOrder', () => {
  it('is a permutation of 1..size', () => {
    expect(
      standardSeedOrder(8)
        .slice()
        .sort((a, b) => a - b),
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('pairs seed 1 against seed 4 (the round-1 draw for a 4-draw)', () => {
    const order = standardSeedOrder(4);
    const match0 = [order[0], order[1]].sort((a, b) => a - b);
    const match1 = [order[2], order[3]].sort((a, b) => a - b);
    expect([match0, match1].sort()).toEqual([
      [1, 4],
      [2, 3],
    ]);
  });

  it('keeps seeds 1-4 in separate round-1 quarters for a draw of 8 (can only meet from the semifinal on)', () => {
    const order = standardSeedOrder(8);
    const quarterOf = (seed: number) => Math.floor(order.indexOf(seed) / 2);
    const quarters = [1, 2, 3, 4].map(quarterOf);
    expect(new Set(quarters).size).toBe(4); // all four top seeds in distinct quarters
  });
});

describe('buildFirstRoundPairings', () => {
  it('pairs a full power-of-2 draw with no byes', () => {
    const pairings = buildFirstRoundPairings(['e1', 'e2', 'e3', 'e4'], 4);
    expect(pairings).toHaveLength(2);
    expect(
      pairings.every(
        (p) => p.slotA.entryId !== null && p.slotB.entryId !== null,
      ),
    ).toBe(true);
  });

  it('gives byes to the top seeds first when the draw is not a full power of 2', () => {
    // 3 entries into a draw of 4 -> exactly one bye, and seed 1 (e1) must
    // be the one who receives it (an empty-slot opponent = free advance).
    const pairings = buildFirstRoundPairings(
      ['e1', 'e2', 'e3'],
      4,
      'topSeedsFirst',
    );
    const seed1Match = pairings.find(
      (p) => p.slotA.seed === 1 || p.slotB.seed === 1,
    )!;
    const seed1Slot =
      seed1Match.slotA.seed === 1 ? seed1Match.slotA : seed1Match.slotB;
    const opponentSlot =
      seed1Match.slotA.seed === 1 ? seed1Match.slotB : seed1Match.slotA;
    expect(seed1Slot.entryId).toBe('e1');
    expect(opponentSlot.entryId).toBeNull();
    // Total non-null slots across the round equals the entry count.
    const filled = pairings
      .flatMap((p) => [p.slotA, p.slotB])
      .filter((s) => s.entryId !== null);
    expect(filled).toHaveLength(3);
  });

  it('produces drawSize/2 pairings covering every seed exactly once', () => {
    const pairings = buildFirstRoundPairings(['e1', 'e2', 'e3', 'e4', 'e5'], 8);
    expect(pairings).toHaveLength(4);
    const seeds = pairings
      .flatMap((p) => [p.slotA.seed, p.slotB.seed])
      .sort((a, b) => a - b);
    expect(seeds).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('totalRounds', () => {
  it.each([
    [2, 1],
    [4, 2],
    [8, 3],
    [16, 4],
  ])('drawSize %i -> %i rounds', (size, expected) => {
    expect(totalRounds(size)).toBe(expected);
  });
});

describe('nextSlot', () => {
  it('routes even match indices to slot A and odd to slot B of the next round', () => {
    expect(nextSlot(0)).toEqual({ nextMatchIndex: 0, slot: 'A' });
    expect(nextSlot(1)).toEqual({ nextMatchIndex: 0, slot: 'B' });
    expect(nextSlot(2)).toEqual({ nextMatchIndex: 1, slot: 'A' });
    expect(nextSlot(3)).toEqual({ nextMatchIndex: 1, slot: 'B' });
  });
});
