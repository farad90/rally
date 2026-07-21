import { assignGroups, buildRoundRobinPairings } from './round-robin';

describe('buildRoundRobinPairings', () => {
  it('generates every pair exactly once for an even number of entries (single leg)', () => {
    const pairings = buildRoundRobinPairings(['a', 'b', 'c', 'd'], 'single');
    expect(pairings).toHaveLength(6); // C(4,2)
    const pairKey = (p: { entryAId: string; entryBId: string }) =>
      [p.entryAId, p.entryBId].sort().join('-');
    const uniquePairs = new Set(pairings.map(pairKey));
    expect(uniquePairs.size).toBe(6);
  });

  it('handles an odd number of entries via a bye, still covering every real pair once', () => {
    const pairings = buildRoundRobinPairings(['a', 'b', 'c'], 'single');
    expect(pairings).toHaveLength(3); // C(3,2)
    const pairKey = (p: { entryAId: string; entryBId: string }) =>
      [p.entryAId, p.entryBId].sort().join('-');
    expect(new Set(pairings.map(pairKey)).size).toBe(3);
    expect(
      pairings.some(
        (p) => p.entryAId === '__bye__' || p.entryBId === '__bye__',
      ),
    ).toBe(false);
  });

  it('doubles fixtures with reversed entries for legs: double', () => {
    const single = buildRoundRobinPairings(['a', 'b', 'c', 'd'], 'single');
    const double = buildRoundRobinPairings(['a', 'b', 'c', 'd'], 'double');
    expect(double).toHaveLength(single.length * 2);
    const reversedExists = single.every((p) =>
      double.some(
        (d) => d.entryAId === p.entryBId && d.entryBId === p.entryAId,
      ),
    );
    expect(reversedExists).toBe(true);
  });

  it('spreads each entry across multiple rounds without repeating within a round', () => {
    const pairings = buildRoundRobinPairings(
      ['a', 'b', 'c', 'd', 'e', 'f'],
      'single',
    );
    const rounds = new Set(pairings.map((p) => p.round));
    expect(rounds.size).toBe(5); // n-1 rounds for even n
    for (const round of rounds) {
      const entriesInRound = pairings
        .filter((p) => p.round === round)
        .flatMap((p) => [p.entryAId, p.entryBId]);
      expect(new Set(entriesInRound).size).toBe(entriesInRound.length);
    }
  });
});

describe('assignGroups', () => {
  it('snake-drafts seeds across groups so consecutive seeds do not cluster', () => {
    const groups = assignGroups(['s1', 's2', 's3', 's4', 's5', 's6'], 3);
    expect(groups).toHaveLength(3);
    expect(groups.flat().sort()).toEqual(['s1', 's2', 's3', 's4', 's5', 's6']);
    // Standard snake for 3 groups over 6 seeds: [s1,s6], [s2,s5], [s3,s4].
    expect(groups[0]).toEqual(['s1', 's6']);
    expect(groups[1]).toEqual(['s2', 's5']);
    expect(groups[2]).toEqual(['s3', 's4']);
  });

  it('distributes an uneven entry count as evenly as possible', () => {
    const groups = assignGroups(['s1', 's2', 's3', 's4', 's5'], 2);
    const sizes = groups.map((g) => g.length).sort();
    expect(sizes).toEqual([2, 3]);
  });
});
