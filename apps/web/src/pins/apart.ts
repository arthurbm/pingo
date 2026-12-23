/** Where an item is in its row or column, in pixels. */
interface Box {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

interface Shift {
  readonly x: number;
  readonly y: number;
}

/** How far two of them part for one of another row. */
const PARTING = 10;

/**
 * How far each item goes to show where the one that is dragged would land:
 * before the item number `to`. `from` is its own number, or -1 if it comes from
 * another row. With `to` at -1 it would stay where it is, or leave the row.
 *
 * They move away from where the finger is, so that its place stays the same
 * once they have moved.
 */
export const apartFrom = (
  boxes: readonly Box[],
  from: number,
  to: number
): readonly Shift[] => {
  const [first, second] = boxes;
  const down =
    first !== undefined && second !== undefined && first.y !== second.y;
  const startOf = ({ x, y }: Box) => (down ? y : x);
  const endOf = (box: Box) => startOf(box) + (down ? box.height : box.width);
  const moved = boxes[from];
  const next = boxes[from + 1];
  const before = boxes[from - 1];

  let room = PARTING;
  if (moved && next) {
    room = startOf(next) - startOf(moved);
  } else if (moved && before) {
    room = endOf(moved) - endOf(before);
  }
  const stepsOf = (index: number) => {
    if (to < 0) {
      return 0;
    }
    if (from < 0) {
      return Number(index === to) - Number(index === to - 1);
    }
    return (
      Number(index >= to && index < from) - Number(index > from && index < to)
    );
  };
  return boxes.map((_, index) => {
    const by = stepsOf(index) * room || 0;
    return down ? { x: 0, y: by } : { x: by, y: 0 };
  });
};
