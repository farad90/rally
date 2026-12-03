import { validateScore } from './score-validation';
import { ScoringFormatConfig } from '../format-rules/scoring-format';

const bestOf3MatchTiebreak: ScoringFormatConfig = {
  sport: 'tennis',
  preset: 'bestOf3MatchTiebreak',
  noAd: false,
};
const standardBestOf3: ScoringFormatConfig = {
  sport: 'tennis',
  preset: 'standardBestOf3',
  noAd: false,
};
const proSet: ScoringFormatConfig = {
  sport: 'tennis',
  preset: 'proSet',
  noAd: false,
};
const padel: ScoringFormatConfig = { sport: 'padel', goldenPoint: true };
const pickleballBestOf3: ScoringFormatConfig = {
  sport: 'pickleball',
  pointsToWin: 11,
  winBy2: true,
  gamesToWin: 2,
};
const pickleballSingleGame: ScoringFormatConfig = {
  sport: 'pickleball',
  pointsToWin: 15,
  winBy2: true,
  gamesToWin: 1,
};

describe('validateScore — tennis', () => {
  it('accepts a straight-sets win', () => {
    expect(
      validateScore(
        [
          { a: 6, b: 4 },
          { a: 6, b: 3 },
        ],
        standardBestOf3,
      ),
    ).toEqual({
      winner: 'a',
      setsWonByA: 2,
      setsWonByB: 0,
    });
  });

  it('accepts a 7-6 tiebreak set', () => {
    expect(
      validateScore(
        [
          { a: 7, b: 6 },
          { a: 6, b: 2 },
        ],
        standardBestOf3,
      ).winner,
    ).toBe('a');
  });

  it('accepts a 10-point match tiebreak as the decider under bestOf3MatchTiebreak', () => {
    const result = validateScore(
      [
        { a: 6, b: 4 },
        { a: 3, b: 6 },
        { a: 10, b: 7 },
      ],
      bestOf3MatchTiebreak,
    );
    expect(result).toEqual({ winner: 'a', setsWonByA: 2, setsWonByB: 1 });
  });

  it('rejects a 10-point breaker when the format does not allow one', () => {
    expect(() =>
      validateScore(
        [
          { a: 6, b: 4 },
          { a: 3, b: 6 },
          { a: 10, b: 7 },
        ],
        standardBestOf3,
      ),
    ).toThrow();
  });

  it('rejects an incomplete match', () => {
    expect(() => validateScore([{ a: 6, b: 4 }], standardBestOf3)).toThrow(
      /not complete/,
    );
  });

  it('rejects an invalid set score (no valid tennis set is 6-5)', () => {
    expect(() =>
      validateScore(
        [
          { a: 6, b: 5 },
          { a: 6, b: 4 },
        ],
        standardBestOf3,
      ),
    ).toThrow(/Invalid set/);
  });

  it('a pro set needs only 1 set to win', () => {
    expect(validateScore([{ a: 8, b: 6 }], proSet)).toEqual({
      winner: 'a',
      setsWonByA: 1,
      setsWonByB: 0,
    });
  });
});

describe('validateScore — padel', () => {
  it('accepts a straight-sets win (no match tiebreak allowed for padel)', () => {
    expect(
      validateScore(
        [
          { a: 6, b: 2 },
          { a: 7, b: 5 },
        ],
        padel,
      ).winner,
    ).toBe('a');
  });

  it('rejects a 10-point breaker (padel always plays a full 3rd set)', () => {
    expect(() =>
      validateScore(
        [
          { a: 6, b: 4 },
          { a: 4, b: 6 },
          { a: 10, b: 8 },
        ],
        padel,
      ),
    ).toThrow();
  });
});

describe('validateScore — pickleball', () => {
  it('accepts a best-of-3 win to 11, win by 2', () => {
    expect(
      validateScore(
        [
          { a: 11, b: 7 },
          { a: 9, b: 11 },
          { a: 11, b: 9 },
        ],
        pickleballBestOf3,
      ),
    ).toEqual({
      winner: 'a',
      setsWonByA: 2,
      setsWonByB: 1,
    });
  });

  it('enforces win-by-2 (11-10 is not a valid finish)', () => {
    expect(() =>
      validateScore(
        [
          { a: 11, b: 10 },
          { a: 11, b: 5 },
        ],
        pickleballBestOf3,
      ),
    ).toThrow();
  });

  it('accepts a single-game format needing only 1 game to win', () => {
    expect(validateScore([{ a: 15, b: 12 }], pickleballSingleGame)).toEqual({
      winner: 'a',
      setsWonByA: 1,
      setsWonByB: 0,
    });
  });
});

describe('validateScore — tennis singleSet (one set to six, no-ad)', () => {
  const singleSet: ScoringFormatConfig = {
    sport: 'tennis',
    preset: 'singleSet',
    noAd: true,
  };
  it.each([
    [6, 0],
    [6, 4],
    [7, 5],
    [7, 6],
  ])('accepts %i-%i', (a, b) => {
    expect(validateScore([{ a, b }], singleSet).winner).toBe('a');
    expect(validateScore([{ a: b, b: a }], singleSet).winner).toBe('b');
  });
  it('rejects 6-5, 5-3 and a 10-point decider', () => {
    for (const [a, b] of [
      [6, 5],
      [5, 3],
      [10, 8],
    ]) {
      expect(() => validateScore([{ a, b }], singleSet)).toThrow();
    }
  });
  it('refuses a second set', () => {
    expect(() =>
      validateScore(
        [
          { a: 6, b: 4 },
          { a: 6, b: 3 },
        ],
        singleSet,
      ),
    ).toThrow();
  });
});

describe('validateScore — tiebreak of a 7-6 set', () => {
  const singleSet: ScoringFormatConfig = {
    sport: 'tennis',
    preset: 'singleSet',
    noAd: true,
  };
  it('accepts 7-6 with the tiebreak points', () => {
    expect(
      validateScore([{ a: 7, b: 6, tb: { a: 7, b: 5 } }], singleSet).winner,
    ).toBe('a');
    expect(
      validateScore([{ a: 6, b: 7, tb: { a: 8, b: 10 } }], singleSet).winner,
    ).toBe('b');
  });
  it('rejects a tiebreak that disagrees with the set or is not a tiebreak', () => {
    for (const set of [
      { a: 7, b: 6, tb: { a: 5, b: 7 } }, // winner mismatch
      { a: 7, b: 6, tb: { a: 7, b: 6 } }, // not two clear
      { a: 7, b: 6, tb: { a: 5, b: 3 } }, // not to seven
      { a: 6, b: 4, tb: { a: 7, b: 3 } }, // no tiebreak in 6-4
      { a: 7, b: 5, tb: { a: 7, b: 3 } },
    ]) {
      expect(() => validateScore([set], singleSet)).toThrow();
    }
  });
});
