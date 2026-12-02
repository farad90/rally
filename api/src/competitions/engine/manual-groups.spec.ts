import { arrangeManualGroups } from './manual-groups';

const e = (name: string, group?: number) => ({ name, group });

describe('arrangeManualGroups', () => {
  it('orders group by group and keeps input order inside a group', () => {
    const { ordered, groups } = arrangeManualGroups(
      [e('a', 1), e('b', 0), e('c', 1), e('d', 0)],
      2,
    );
    expect(ordered.map((x) => x.name)).toEqual(['b', 'd', 'a', 'c']);
    expect(groups).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });
  it('rejects a mix of placed and unplaced entries', () => {
    expect(() => arrangeManualGroups([e('a', 0), e('b')], 1)).toThrow();
  });
  it('rejects an out-of-range group and a group of one', () => {
    expect(() => arrangeManualGroups([e('a', 2), e('b', 0)], 2)).toThrow();
    expect(() =>
      arrangeManualGroups([e('a', 0), e('b', 0), e('c', 1)], 2),
    ).toThrow(/at least two/);
  });
});
