import { computeBoxRollover } from './box-rollover';

describe('computeBoxRollover', () => {
  it('promotes top N up and relegates bottom N down between adjacent boxes (3 boxes, 1/1)', () => {
    const boxes = [
      ['A1', 'A2', 'A3', 'A4'],
      ['B1', 'B2', 'B3', 'B4'],
      ['C1', 'C2', 'C3', 'C4'],
    ];
    const result = computeBoxRollover(boxes, 1, 1);

    expect(result.promotedOutOf).toEqual([[], ['B1'], ['C1']]);
    expect(result.relegatedOutOf).toEqual([['A4'], ['B4'], []]);
    expect(result.stayedIn).toEqual([
      ['A1', 'A2', 'A3'],
      ['B2', 'B3'],
      ['C2', 'C3', 'C4'],
    ]);
    // Box 0 (top): stays minus relegated, plus promoted-in from box 1.
    expect(result.nextBoxMembers[0].sort()).toEqual(
      ['A1', 'A2', 'A3', 'B1'].sort(),
    );
    // Box 1 (middle): stays, plus promoted-in from box 2, plus relegated-in from box 0.
    expect(result.nextBoxMembers[1].sort()).toEqual(
      ['B2', 'B3', 'C1', 'A4'].sort(),
    );
    // Box 2 (bottom): stays, plus relegated-in from box 1.
    expect(result.nextBoxMembers[2].sort()).toEqual(
      ['C2', 'C3', 'C4', 'B4'].sort(),
    );

    // Conservation: every entry accounted for exactly once.
    const total = result.nextBoxMembers.flat();
    expect(total.sort()).toEqual(boxes.flat().sort());
  });

  it('top box has no promotion target — promotees effectively stay at the top', () => {
    const boxes = [
      ['A1', 'A2'],
      ['B1', 'B2'],
    ];
    const result = computeBoxRollover(boxes, 1, 1);
    expect(result.promotedOutOf[0]).toEqual([]); // nothing above the top box
    expect(result.nextBoxMembers[0].sort()).toEqual(['A1', 'B1'].sort());
  });

  it('bottom box has no relegation target — relegatees effectively stay at the bottom', () => {
    const boxes = [
      ['A1', 'A2'],
      ['B1', 'B2'],
    ];
    const result = computeBoxRollover(boxes, 1, 1);
    expect(result.relegatedOutOf[1]).toEqual([]); // nothing below the bottom box
    expect(result.nextBoxMembers[1].sort()).toEqual(['B2', 'A2'].sort());
  });

  it('a single box has no promotion or relegation targets at all — everyone stays', () => {
    const boxes = [['A1', 'A2', 'A3']];
    const result = computeBoxRollover(boxes, 1, 1);
    expect(result.nextBoxMembers).toEqual([['A1', 'A2', 'A3']]);
    expect(result.promotedOutOf).toEqual([[]]);
    expect(result.relegatedOutOf).toEqual([[]]);
  });

  it('a box smaller than promoteCount + relegateCount degrades gracefully (no double-counted entry)', () => {
    // Middle box has only 1 entry — promoteCount=1 takes it, leaving
    // nothing for relegateCount=1 to take.
    const boxes = [['A1', 'A2'], ['B1'], ['C1', 'C2']];
    const result = computeBoxRollover(boxes, 1, 1);
    expect(result.promotedOutOf[1]).toEqual(['B1']);
    expect(result.relegatedOutOf[1]).toEqual([]);
    expect(result.stayedIn[1]).toEqual([]);
    const total = result.nextBoxMembers.flat();
    expect(total.sort()).toEqual(boxes.flat().sort());
    expect(new Set(total).size).toBe(total.length); // no duplicates
  });

  it('odd counts / uneven box sizes are tolerated (no crash, full conservation)', () => {
    const boxes = [
      ['A1', 'A2', 'A3', 'A4', 'A5'],
      ['B1', 'B2'],
    ];
    const result = computeBoxRollover(boxes, 2, 1);
    const total = result.nextBoxMembers.flat();
    expect(total.sort()).toEqual(boxes.flat().sort());
    expect(new Set(total).size).toBe(total.length);
  });

  it('promoteCount/relegateCount larger than the box just moves everyone possible, capped', () => {
    const boxes = [['A1'], ['B1', 'B2']];
    const result = computeBoxRollover(boxes, 5, 5);
    // Box 1 has 2 entries; promoteCount=5 caps at 2 (all of them promote).
    expect(result.promotedOutOf[1]).toEqual(['B1', 'B2']);
    expect(result.stayedIn[1]).toEqual([]);
    const total = result.nextBoxMembers.flat();
    expect(total.sort()).toEqual(boxes.flat().sort());
  });
});
