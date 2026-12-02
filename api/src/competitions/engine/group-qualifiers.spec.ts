import { buildFirstRoundPairings, nextPowerOfTwo } from './bracket-seeding';
import { seedGroupQualifiers } from './group-qualifiers';

const groupsOf = (count: number, each: number) =>
  Array.from({ length: count }, (_, g) =>
    Array.from(
      { length: each },
      (_, p) => `${String.fromCharCode(65 + g)}${p + 1}`,
    ),
  );

describe('seedGroupQualifiers', () => {
  it.each([
    [2, 2],
    [3, 2],
    [4, 2],
    [5, 2],
    [3, 3],
    [4, 4],
  ])(
    '%i groups x %i: no first-round rematch, winners seeded first',
    (count, each) => {
      const seeded = seedGroupQualifiers(groupsOf(count, each));

      expect(new Set(seeded).size).toBe(count * each);
      expect(seeded.slice(0, count)).toEqual(
        groupsOf(count, 1).map((g) => g[0]),
      );
      const pairs = buildFirstRoundPairings(
        seeded,
        nextPowerOfTwo(seeded.length),
        'topSeedsFirst',
      );
      for (const { slotA, slotB } of pairs) {
        if (!slotA.entryId || !slotB.entryId) {
          continue;
        }
        expect(slotA.entryId[0]).not.toBe(slotB.entryId[0]);
      }
    },
  );

  it('gives the byes to group winners', () => {
    const seeded = seedGroupQualifiers(groupsOf(3, 2));
    const byes = buildFirstRoundPairings(seeded, 8, 'topSeedsFirst')
      .filter((p) => !p.slotA.entryId || !p.slotB.entryId)
      .map((p) => p.slotA.entryId ?? p.slotB.entryId);
    expect(byes.sort()).toEqual(['A1', 'B1']);
  });

  it('keeps a single group in finishing order', () => {
    expect(seedGroupQualifiers([['A1', 'A2']])).toEqual(['A1', 'A2']);
  });
});
