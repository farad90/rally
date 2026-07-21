import { reachableEntryIds } from './ladder-reach';

const STANDINGS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']; // ranks 1..7
const noLeave = () => false;

describe('reachableEntryIds', () => {
  it('reaches exactly reachUp entries above and reachDown entries below', () => {
    // p5 (rank 5), reach up 3 / down 1 -> p2,p3,p4 above and p6 below.
    const result = reachableEntryIds(STANDINGS, 'p5', 3, 1, false, noLeave);
    expect(result.sort()).toEqual(['p2', 'p3', 'p4', 'p6']);
  });

  it('clamps at the top/bottom of the ladder without erroring', () => {
    const result = reachableEntryIds(STANDINGS, 'p1', 3, 0, false, noLeave);
    expect(result).toEqual([]); // nobody above rank 1
  });

  it('skips leave players and does not count them toward the reach budget when leavePlayersCountTowardReach=false', () => {
    // p2 is on leave; with skip-and-extend, the up-3 walk from p5 should
    // still surface 3 real targets by reaching one rung further (p1).
    const onLeave = (id: string) => id === 'p2';
    const result = reachableEntryIds(STANDINGS, 'p5', 3, 0, false, onLeave);
    expect(result.sort()).toEqual(['p1', 'p3', 'p4']);
  });

  it('counts leave players toward the reach budget (without making them targets) when leavePlayersCountTowardReach=true', () => {
    const onLeave = (id: string) => id === 'p2';
    const result = reachableEntryIds(STANDINGS, 'p5', 3, 0, true, onLeave);
    // p2 consumes one of the 3 rungs but is not itself challengeable.
    expect(result.sort()).toEqual(['p3', 'p4']);
  });

  it('returns an empty list for an entry not present in the standings', () => {
    expect(reachableEntryIds(STANDINGS, 'ghost', 3, 3, false, noLeave)).toEqual(
      [],
    );
  });
});
