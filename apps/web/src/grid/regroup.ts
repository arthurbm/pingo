import type { Group, Shape } from "./arrange.ts";
import { group, grouping, isSameShape } from "./arrange.ts";

/** How many blocks around a change may be arranged again. */
const REACH = 2;
/** What it costs that one more card changes its place, beside how it looks. */
const MOVED = 5;
/** With more cards than this between what stays, it is not the same page. */
const MOST_CHANGED = 12;

/** Cards that were arranged before. The same text is the same shape. */
export interface Grouped {
  readonly groups: readonly Group[];
  readonly shapes: readonly Shape[];
}

const cost = (groups: readonly Group[]) =>
  groups.reduce((sum, each) => sum + each.cost, 0);
const countIn = (groups: readonly Group[]) =>
  groups.reduce((sum, { count }) => sum + count, 0);

/** How many are the same from the start, and from the end. */
const sameIn = (before: readonly Shape[], after: readonly Shape[]) => {
  const most = Math.min(before.length, after.length);
  let head = 0;
  while (head < most && isSameShape(before[head], after[head])) {
    head += 1;
  }
  let tail = 0;
  while (
    tail < most - head &&
    isSameShape(before.at(-1 - tail), after.at(-1 - tail))
  ) {
    tail += 1;
  }
  return { head, tail };
};

/** The first and the last block that a change is in. */
const touched = ({ groups, shapes }: Grouped, head: number, tail: number) => {
  let first = 0;
  let above = 0;
  while (first < groups.length && above + (groups[first]?.count ?? 0) <= head) {
    above += groups[first]?.count ?? 0;
    first += 1;
  }
  let last = groups.length;
  let below = 0;
  while (last > first && below + (groups[last - 1]?.count ?? 0) <= tail) {
    below += groups[last - 1]?.count ?? 0;
    last -= 1;
  }
  return { first, last: Math.max(first, shapes.length === 0 ? 0 : last) };
};

/**
 * The blocks for these cards, when some of them were arranged `before`. Only the
 * blocks around what changed are chosen again, so a card that leaves is a gap
 * that its neighbours close, and everything else only goes up or down. The best
 * blocks of all could be others, and would move half of the screen.
 */
export const regroup = (
  before: Grouped,
  shapes: readonly Shape[],
  columns: number,
  loose: boolean
): readonly Group[] => {
  const { groups } = before;
  const { head, tail } = sameIn(before.shapes, shapes);
  const changed = Math.max(before.shapes.length, shapes.length) - head - tail;
  if (head + tail === 0 || changed > MOST_CHANGED) {
    return group(shapes, columns, loose);
  }
  const { first, last } = touched(before, head, tail);
  let best: readonly Group[] | undefined;
  let least = Number.POSITIVE_INFINITY;
  const top = Math.max(0, first - REACH);
  const highest = countIn(groups.slice(0, top));
  for (let more = 0; more <= Math.min(REACH, groups.length - last); more += 1) {
    const end = groups.slice(last + more);
    const middle = shapes.slice(highest, shapes.length - countIn(end));
    const blocksFrom = grouping(middle, columns, loose && end.length === 0);
    const left = cost(groups.slice(last + more, last + REACH));
    for (let from = top; from <= first; from += 1) {
      const start = groups.slice(top, from);
      const skipped = countIn(start);
      const chosen = blocksFrom(skipped);
      if (chosen) {
        const all =
          cost(chosen) + MOVED * (middle.length - skipped) + cost(start) + left;
        if (all < least) {
          least = all;
          best = [...groups.slice(0, from), ...chosen, ...end];
        }
      }
    }
  }
  return best ?? group(shapes, columns, loose);
};
