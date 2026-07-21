import { applyLadderResult } from './ladder-standing-policy';

const STANDINGS = ['p1', 'p2', 'p3', 'p4', 'p5']; // ranks 1..5

describe('applyLadderResult — swap', () => {
  it('exchanges only the winner and loser ranks, nobody else moves', () => {
    // p4 (rank 4) upsets p2 (rank 2).
    const next = applyLadderResult(STANDINGS, 'p4', 'p2', 'swap');
    expect(next).toEqual(['p1', 'p4', 'p3', 'p2', 'p5']);
  });

  it('is a no-op if the winner already outranks the loser', () => {
    const next = applyLadderResult(STANDINGS, 'p2', 'p4', 'swap');
    expect(next).toEqual(STANDINGS);
  });
});

describe('applyLadderResult — cascade', () => {
  it('winner takes the loser exact rank; everyone between shifts down one', () => {
    // p4 (rank 4) upsets p2 (rank 2): p4 -> rank 2, p2/p3 each drop one rank.
    const next = applyLadderResult(STANDINGS, 'p4', 'p2', 'cascade');
    expect(next).toEqual(['p1', 'p4', 'p2', 'p3', 'p5']);
  });

  it('handles an adjacent-rank upset as a simple swap-equivalent', () => {
    const next = applyLadderResult(STANDINGS, 'p3', 'p2', 'cascade');
    expect(next).toEqual(['p1', 'p3', 'p2', 'p4', 'p5']);
  });

  it('handles the bottom seed upsetting rank 1', () => {
    const next = applyLadderResult(STANDINGS, 'p5', 'p1', 'cascade');
    expect(next).toEqual(['p5', 'p1', 'p2', 'p3', 'p4']);
  });

  it('is a no-op if the winner already outranks the loser', () => {
    const next = applyLadderResult(STANDINGS, 'p1', 'p3', 'cascade');
    expect(next).toEqual(STANDINGS);
  });
});

it('throws if either entry is not in the standings', () => {
  expect(() => applyLadderResult(STANDINGS, 'ghost', 'p2', 'swap')).toThrow();
});
