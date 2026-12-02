/**
 * An organizer's hand-made group draw: each entry says which group it is in
 * (0 = group A). Pure — returns the entries ordered group by group (so the
 * group holding the lowest seed is A, which is how the rest of the engine
 * labels groups) and, per group, the indices into that ordered list.
 *
 * Either every entry carries a group or none does; every group in
 * `0..numberOfGroups-1` needs at least two entries (a round robin of one has
 * no matches).
 */
export function arrangeManualGroups<T extends { group?: number }>(
  entries: T[],
  numberOfGroups: number,
): { ordered: T[]; groups: number[][] } {
  if (entries.some((e) => e.group === undefined)) {
    throw new Error('Every entry needs a group (or none of them)');
  }
  const members: T[][] = Array.from({ length: numberOfGroups }, () => []);
  for (const entry of entries) {
    const g = entry.group as number;
    if (!Number.isInteger(g) || g < 0 || g >= numberOfGroups) {
      throw new Error(
        `Group ${g} is outside the ${numberOfGroups} groups of this competition`,
      );
    }
    members[g].push(entry);
  }
  members.forEach((m, g) => {
    if (m.length < 2) {
      throw new Error(`Group ${g + 1} needs at least two entries`);
    }
  });
  const ordered = members.flat();
  let next = 0;
  const groups = members.map((m) => m.map(() => next++));
  return { ordered, groups };
}
