import {
  backdrawEntryFor,
  backdrawFinalRound,
  backdrawNextSlot,
  buildBackdrawShape,
} from './backdraw';

describe('buildBackdrawShape — Double Elimination losers bracket (all rounds feed)', () => {
  it('matches the standard 8-team double-elim losers bracket shape: 4 rounds, 2/2/1/1 matches', () => {
    const shape = buildBackdrawShape(8, [1, 2, 3]);
    expect(shape.map((r) => r.matches)).toEqual([2, 2, 1, 1]);
    expect(shape.map((r) => r.kind)).toEqual([
      'initial',
      'drop',
      'consolidation',
      'drop',
    ]);
    // Conservation: total WB losers entering (4+2+1=7) minus 1 champion = 6 LB matches.
    expect(shape.reduce((sum, r) => sum + r.matches, 0)).toBe(6);
  });

  it('matches the standard 4-team double-elim losers bracket shape: 2 rounds, 1/1 matches', () => {
    const shape = buildBackdrawShape(4, [1, 2]);
    expect(shape.map((r) => r.matches)).toEqual([1, 1]);
    expect(shape.reduce((sum, r) => sum + r.matches, 0)).toBe(2); // (2+1)-1
  });

  it('16-team spot-check: 6 rounds, correct total match conservation', () => {
    const shape = buildBackdrawShape(16, [1, 2, 3, 4]);
    expect(shape).toHaveLength(6);
    // WB losers entering: 8+4+2+1 = 15 -> 14 LB matches to reach 1 champion.
    expect(shape.reduce((sum, r) => sum + r.matches, 0)).toBe(14);
    expect(shape[0].kind).toBe('initial');
    expect(shape[shape.length - 1].kind).toBe('drop');
    expect(shape[shape.length - 1].feedsFromWinnersRound).toBe(4);
  });
});

describe('buildBackdrawShape — Consolation (round 1 only, the default)', () => {
  it('reduces to one plain bracket: 2 rounds for an 8-draw (4 R1 losers -> 1 champion)', () => {
    const shape = buildBackdrawShape(8, [1]);
    expect(shape.map((r) => r.matches)).toEqual([2, 1]);
    expect(shape.map((r) => r.kind)).toEqual(['initial', 'consolidation']);
  });
});

describe('buildBackdrawShape — Feed-in (staggered, rounds 1 and 2)', () => {
  it('produces the staggered backdraw shape for an 8-draw: 2/2/1 across 3 rounds', () => {
    const shape = buildBackdrawShape(8, [1, 2]);
    expect(shape.map((r) => r.matches)).toEqual([2, 2, 1]);
    expect(shape.map((r) => r.kind)).toEqual([
      'initial',
      'drop',
      'consolidation',
    ]);
    // 4 R1 losers + 2 R2 losers = 6 entrants -> 5 matches to 1 champion.
    expect(shape.reduce((sum, r) => sum + r.matches, 0)).toBe(5);
  });
});

describe('buildBackdrawShape — edge cases', () => {
  it('empty feed set produces an empty shape', () => {
    expect(buildBackdrawShape(8, [])).toEqual([]);
  });

  it('a lone-entrant initial feed round (e.g. only the final configured) auto-survives without a match', () => {
    // drawSize 8, only round 3 (the final, 1 loser) feeds -> no opponent to
    // pair against at the start, so the shape is empty (that lone entrant
    // is the "backdraw champion" by default, no fixture needed).
    const shape = buildBackdrawShape(8, [3]);
    expect(shape).toEqual([]);
  });

  it('out-of-range and duplicate feed rounds are ignored', () => {
    const a = buildBackdrawShape(8, [1, 2, 3]);
    const b = buildBackdrawShape(8, [1, 1, 2, 3, 3, 99, 0, -1]);
    expect(b).toEqual(a);
  });
});

describe('backdrawEntryFor / backdrawNextSlot — full 8-team double-elim routing', () => {
  const shape = buildBackdrawShape(8, [1, 2, 3]);

  it('routes all 4 round-1 winners-bracket losers into the initial round (2 matches, both slots)', () => {
    expect(backdrawEntryFor(shape, 1, 0)).toEqual({
      round: 1,
      matchIndex: 0,
      slot: 'A',
    });
    expect(backdrawEntryFor(shape, 1, 1)).toEqual({
      round: 1,
      matchIndex: 0,
      slot: 'B',
    });
    expect(backdrawEntryFor(shape, 1, 2)).toEqual({
      round: 1,
      matchIndex: 1,
      slot: 'A',
    });
    expect(backdrawEntryFor(shape, 1, 3)).toEqual({
      round: 1,
      matchIndex: 1,
      slot: 'B',
    });
  });

  it('routes both round-2 winners-bracket losers into the drop round (round 2), slot B', () => {
    expect(backdrawEntryFor(shape, 2, 0)).toEqual({
      round: 2,
      matchIndex: 0,
      slot: 'B',
    });
    expect(backdrawEntryFor(shape, 2, 1)).toEqual({
      round: 2,
      matchIndex: 1,
      slot: 'B',
    });
  });

  it('routes the winners-final loser into the LB final (round 4), slot B', () => {
    expect(backdrawEntryFor(shape, 3, 0)).toEqual({
      round: 4,
      matchIndex: 0,
      slot: 'B',
    });
  });

  it('advances initial-round winners into the drop round at the same index, slot A', () => {
    expect(backdrawNextSlot(shape, 1, 0)).toEqual({
      round: 2,
      matchIndex: 0,
      slot: 'A',
    });
    expect(backdrawNextSlot(shape, 1, 1)).toEqual({
      round: 2,
      matchIndex: 1,
      slot: 'A',
    });
  });

  it('advances drop-round (round 2) winners into consolidation (round 3) via halving', () => {
    expect(backdrawNextSlot(shape, 2, 0)).toEqual({
      round: 3,
      matchIndex: 0,
      slot: 'A',
    });
    expect(backdrawNextSlot(shape, 2, 1)).toEqual({
      round: 3,
      matchIndex: 0,
      slot: 'B',
    });
  });

  it('advances the consolidation-round (round 3) winner into the LB final (round 4), slot A', () => {
    expect(backdrawNextSlot(shape, 3, 0)).toEqual({
      round: 4,
      matchIndex: 0,
      slot: 'A',
    });
  });

  it('the LB final (round 4) has no further routing — it is the backdraw champion', () => {
    expect(backdrawNextSlot(shape, 4, 0)).toBeNull();
    expect(backdrawFinalRound(shape)).toBe(4);
  });

  it('every winners round from 1..3 has a feed entry point (full double-elim coverage)', () => {
    for (const r of [1, 2, 3]) {
      expect(backdrawEntryFor(shape, r, 0)).not.toBeNull();
    }
  });
});

describe('backdrawEntryFor — a winners round not configured as a feed source', () => {
  it('returns null (e.g. round 2 for a Consolation with only round 1 configured)', () => {
    const shape = buildBackdrawShape(8, [1]);
    expect(backdrawEntryFor(shape, 2, 0)).toBeNull();
  });
});
