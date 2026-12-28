/**
 * Where each card goes. Everything is whole columns and whole lines of text, so
 * edges and lines meet across the grid.
 *
 * Cards fill blocks that take the full width, one below another, so there are
 * no holes. A block is a row of cards of one height, or a tall card beside two
 * rows. In both, going by the top of each card and then from the left gives the
 * order of the notes, which is also the order of the elements.
 *
 * Blocks are chosen from the last note to the first, so what comes before a
 * note never changes how the ones after it are grouped. When a note arrives,
 * only the first few blocks differ.
 */

/** What a card keeps for itself besides text, and the gap below it, in lines. */
export const FRAME_LINES = 3;
/** The fewest and the most columns a card takes. */
export const NARROWEST = 2;
export const WIDEST = 5;
/** The most lines of text in one card. */
const TALLEST = 13;
/** The most lines in each of the two rows beside a tall card. */
const TALLEST_BESIDE = 7;

/** How the text of a card would fill a width. */
export interface Fill {
  /** How much of those lines has text, from 0 to 1. */
  readonly ink: number;
  /** Lines of the whole text. */
  readonly lines: number;
  /** How many of them the title takes. */
  readonly title: number;
}

/** What the arrangement knows about a card: its text at each width. */
export interface Shape {
  /** By number of columns. */
  readonly at: readonly Fill[];
}

/** Whether two texts fill every width alike. One that comes back is a new object. */
export const isSameShape = (a: Shape | undefined, b: Shape | undefined) =>
  a === b ||
  (a !== undefined &&
    b !== undefined &&
    a.at.every(({ ink, lines, title }, span) => {
      const other = b.at[span];
      return (
        ink === other?.ink && lines === other.lines && title === other.title
      );
    }));

/** In columns and lines from the top left corner of the grid. */
export interface Place {
  readonly column: number;
  /** Lines of text it has room for. */
  readonly lines: number;
  readonly span: number;
  readonly top: number;
}

/** Cards side by side, all with the same height. */
interface Row {
  readonly cost: number;
  readonly lines: number;
  readonly spans: readonly number[];
}

interface Block {
  /** Of this block and every one after it. */
  readonly cost: number;
  readonly count: number;
  readonly height: number;
  /** Relative to the top of the block. */
  readonly places: readonly Place[];
}

/** A block on its own, with what it costs alone. */
export type Group = Block;

const FAR = Number.POSITIVE_INFINITY;

/** How many of its lines a text should show at least. */
const wantedLines = (lines: number) =>
  Math.min(lines <= 7 ? lines : 7 + (lines - 7) * 0.35, 11);

/** How much room a text should get, in columns times lines. */
const wantedRoom = (room: number) =>
  Math.min(room <= 12 ? room : 12 + (room - 12) * 0.42, 38);

/** With fewer lines than this, a longer text could be any other. */
const RECOGNIZABLE = 4;

/** How badly a card suits this size: empty room, or too much or little text. */
const misfit = ({ at }: Shape, span: number, lines: number) => {
  const fill = at[span];
  if (!fill) {
    return FAR;
  }
  const { ink } = fill;
  const shown = Math.min(lines, fill.lines);
  const visible = shown * span * ink;
  const goal = wantedRoom(fill.lines * span * ink);
  const empty = span * lines - visible;
  // A list has little on each line, and still each of them counts.
  const missing = Math.max(0, wantedLines(fill.lines) - shown);
  const unknown = Math.max(0, Math.min(fill.lines, RECOGNIZABLE) - shown);
  return (
    empty * (1 + empty / 14) +
    1.6 * Math.max(0, goal - visible) +
    2.2 * missing * Math.max(2, span * ink) +
    9 * unknown +
    0.35 * Math.max(0, visible - goal)
  );
};

/** The narrowest size where a text has the room it wants at this height. */
const narrowest = (shape: Shape, lines: number, most: number) => {
  for (let span = NARROWEST; span < most; span += 1) {
    const fill = shape.at[span];
    if (
      fill &&
      (fill.lines <= lines ||
        (lines >= wantedLines(fill.lines) &&
          lines * span * fill.ink >= wantedRoom(fill.lines * span * fill.ink)))
    ) {
      return span;
    }
  }
  // Cut anyway, so at the width where that costs least.
  let best = most;
  for (let span = most - 1; span >= NARROWEST; span -= 1) {
    if (misfit(shape, span, lines) < misfit(shape, best, lines)) {
      best = span;
    }
  }
  return best;
};

/** Hands out the columns left over, each to the card that likes it best. */
const stretch = (
  shapes: readonly Shape[],
  start: number,
  spans: number[],
  lines: number,
  spare: number
): boolean => {
  for (let left = spare; left > 0; left -= 1) {
    let chosen = -1;
    let least = FAR;
    for (let index = 0; index < spans.length; index += 1) {
      const span = spans[index] ?? WIDEST;
      const shape = shapes[start + index];
      if (shape && span < WIDEST) {
        const change =
          misfit(shape, span + 1, lines) - misfit(shape, span, lines);
        if (change < least) {
          least = change;
          chosen = index;
        }
      }
    }
    if (chosen < 0) {
      return false;
    }
    spans[chosen] = (spans[chosen] ?? 0) + 1;
  }
  return true;
};

/** How bad each line and column of room beside the last cards is. */
const UNUSED = 0.5;

/** Cards that all have the same width make a dull row. */
const DULL = 3;

/**
 * On a phone, how much worse a short text is alone in its row than beside
 * another one, and how many lines it may have there to count as short.
 */
const ALONE = 14;
const SHORT = 4;

/** What a row costs more because its only card could share it. */
const aloneIn = (shapes: readonly Shape[], start: number, columns: number) => {
  const half = shapes[start]?.at[NARROWEST];
  const isShort = half !== undefined && half.lines <= SHORT;
  // The last one of all has nobody to share with.
  return columns === 2 * NARROWEST && isShort && start < shapes.length - 1
    ? ALONE
    : 0;
};

const rowOf = (
  shapes: readonly Shape[],
  start: number,
  spans: readonly number[],
  lines: number
): Row => {
  let cost = 0;
  for (const [index, span] of spans.entries()) {
    const shape = shapes[start + index];
    cost += shape ? misfit(shape, span, lines) : 0;
  }
  const dull =
    spans.length > 2 && spans.every((span) => span === spans[0]) ? DULL : 0;
  return { cost: cost + dull, lines, spans };
};

/**
 * The rows of this width and height that can start with this card: with as many
 * cards as fit, or one fewer. `loose` also allows room at the end, for the last
 * cards of all.
 */
const rowsFrom = (
  shapes: readonly Shape[],
  start: number,
  width: number,
  lines: number,
  loose = false
): readonly Row[] => {
  const most = Math.min(WIDEST, width);
  const spans: number[] = [];
  let used = 0;
  for (let index = start; index < shapes.length; index += 1) {
    const shape = shapes[index];
    const span = shape ? narrowest(shape, lines, most) : most;
    if (used + span > width) {
      break;
    }
    spans.push(span);
    used += span;
  }
  const rows: Row[] = [];
  if (loose && start + spans.length === shapes.length) {
    // Widening them is worth it while it uses that room better than nothing.
    for (let spare = width - used; spare >= 0; spare -= 1) {
      const wider = [...spans];
      if (stretch(shapes, start, wider, lines, width - used - spare)) {
        const row = rowOf(shapes, start, wider, lines);
        rows.push({ ...row, cost: row.cost + spare * lines * UNUSED });
      }
    }
  }
  for (const drop of [0, 1]) {
    const fewer = spans.slice(0, spans.length - drop);
    const spare = width - fewer.reduce((sum, span) => sum + span, 0);
    if (fewer.length > 0 && stretch(shapes, start, fewer, lines, spare)) {
      rows.push(rowOf(shapes, start, fewer, lines));
    }
  }
  return rows;
};

const placesOf = ({ lines, spans }: Row, column: number, top: number) => {
  let next = column;
  return spans.map((span): Place => {
    const place = { column: next, lines, span, top };
    next += span;
    return place;
  });
};

/** Every note one below another, each as tall as it needs. */
const stack = (shapes: readonly Shape[], columns: number): Group[] =>
  shapes.map(({ at }) => {
    const lines = Math.min(at[columns]?.lines ?? 1, TALLEST);
    return {
      cost: 0,
      count: 1,
      height: lines + FRAME_LINES,
      places: [{ column: 0, lines, span: columns, top: 0 }],
    };
  });

/** What makes a tall card beside two rows better than it looks in numbers. */
const LIVELY = 4;

class Search {
  readonly best: Block[] = [];
  readonly #columns: number;
  readonly #loose: boolean;
  readonly #rows = new Map<number, readonly Row[]>();
  readonly #shapes: readonly Shape[];

  constructor(shapes: readonly Shape[], columns: number, loose: boolean) {
    this.#shapes = shapes;
    this.#columns = columns;
    this.#loose = loose;
  }

  costAt(index: number) {
    return this.best[index]?.cost ?? (index === this.#shapes.length ? 0 : FAR);
  }

  #rowsAt(start: number, width: number, lines: number) {
    const key = (start * 256 + width) * 16 + lines;
    const known = this.#rows.get(key);
    if (known) {
      return known;
    }
    const rows = rowsFrom(this.#shapes, start, width, lines);
    this.#rows.set(key, rows);
    return rows;
  }

  /** Chooses the block that starts with this card. Those after it are known. */
  solve(start: number) {
    let found: Block | undefined;
    let least = FAR;
    const offer = (cost: number, count: number, block: () => Block) => {
      if (count > 0 && cost < least) {
        least = cost;
        found = block();
      }
    };
    for (let lines = 1; lines <= TALLEST; lines += 1) {
      const rows = rowsFrom(
        this.#shapes,
        start,
        this.#columns,
        lines,
        this.#loose
      );
      for (const row of rows) {
        const count = row.spans.length;
        const alone =
          count === 1 ? aloneIn(this.#shapes, start, this.#columns) : 0;
        const cost = row.cost + alone + this.costAt(start + count);
        offer(cost, count, () => ({
          cost,
          count,
          height: lines + FRAME_LINES,
          places: placesOf(row, 0, 0),
        }));
      }
    }
    this.#tallFirst(start, offer);
    this.#tallLast(start, offer);
    if (found) {
      this.best[start] = found;
    }
  }

  /** A tall card on the left, and two rows beside it. */
  #tallFirst(start: number, offer: Offer) {
    this.#tall(start, (span, tall, upper, lower) => {
      for (const above of this.#rowsAt(
        start + 1,
        this.#columns - span,
        upper
      )) {
        const middle = start + 1 + above.spans.length;
        for (const below of this.#rowsAt(middle, this.#columns - span, lower)) {
          const count = 1 + above.spans.length + below.spans.length;
          const cost =
            tall.cost + above.cost + below.cost + this.costAt(start + count);
          offer(cost - LIVELY, count, () => ({
            cost: cost - LIVELY,
            count,
            height: tall.lines + FRAME_LINES,
            places: [
              { column: 0, lines: tall.lines, span, top: 0 },
              ...placesOf(above, span, 0),
              ...placesOf(below, span, upper + FRAME_LINES),
            ],
          }));
        }
      }
    });
  }

  /** The tall card on the right: it comes after the upper row, before the lower. */
  #tallLast(start: number, offer: Offer) {
    for (let count = 1; count <= 4; count += 1) {
      this.#tall(start + count, (span, tall, upper, lower) => {
        const width = this.#columns - span;
        const above = this.#rowsAt(start, width, upper).find(
          ({ spans }) => spans.length === count
        );
        if (!above) {
          return;
        }
        for (const below of this.#rowsAt(start + count + 1, width, lower)) {
          const all = count + 1 + below.spans.length;
          const cost =
            tall.cost + above.cost + below.cost + this.costAt(start + all);
          offer(cost - LIVELY, all, () => ({
            cost: cost - LIVELY,
            count: all,
            height: tall.lines + FRAME_LINES,
            places: [
              ...placesOf(above, 0, 0),
              { column: width, lines: tall.lines, span, top: 0 },
              ...placesOf(below, 0, upper + FRAME_LINES),
            ],
          }));
        }
      });
    }
  }

  /** Each way for this card to be a tall one. Only a long text deserves it. */
  #tall(
    index: number,
    each: (
      span: number,
      tall: { readonly cost: number; readonly lines: number },
      upper: number,
      lower: number
    ) => void
  ) {
    const shape = this.#shapes[index];
    if (!shape) {
      return;
    }
    const widest = Math.min(WIDEST, this.#columns - NARROWEST);
    for (let span = NARROWEST; span <= widest; span += 1) {
      const long = shape.at[span]?.lines ?? 0;
      for (let upper = 1; upper <= TALLEST_BESIDE; upper += 1) {
        for (let lower = 1; lower <= TALLEST_BESIDE; lower += 1) {
          const lines = upper + lower + FRAME_LINES;
          if (long >= lines) {
            const cost = misfit(shape, span, lines);
            each(span, { cost, lines }, upper, lower);
          }
        }
      }
    }
  }
}

type Offer = (cost: number, count: number, block: () => Block) => void;

/**
 * Finds the best blocks for these cards, or for the ones from some card on. Only
 * with `loose` may the last row leave room at its end. Without it there can be
 * no answer.
 */
export const grouping = (
  shapes: readonly Shape[],
  columns: number,
  loose: boolean
): ((start?: number) => readonly Group[] | undefined) => {
  if (columns < 2 * NARROWEST) {
    return (start = 0) => stack(shapes.slice(start), columns);
  }
  const search = new Search(shapes, columns, loose);
  for (let start = shapes.length - 1; start >= 0; start -= 1) {
    search.solve(start);
  }
  return (start = 0) => {
    const groups: Group[] = [];
    let next = start;
    while (next < shapes.length) {
      const block = search.best[next];
      if (!block) {
        return;
      }
      next += block.count;
      groups.push({ ...block, cost: block.cost - search.costAt(next) });
    }
    return groups;
  };
};

/** The best blocks of all, with room at the end where nothing else is possible. */
export const group = (
  shapes: readonly Shape[],
  columns: number,
  loose: boolean
): readonly Group[] =>
  grouping(shapes, columns, loose)() ?? grouping(shapes, columns, true)() ?? [];

/** Where these blocks put each card, one below another. */
export const placesIn = (groups: readonly Group[]): readonly Place[] => {
  const places: Place[] = [];
  let top = 0;
  for (const { height, places: inside } of groups) {
    for (const place of inside) {
      places.push({ ...place, top: place.top + top });
    }
    top += height;
  }
  return places;
};

/** The place of each card, by the same index. */
export const arrange = (
  shapes: readonly Shape[],
  columns: number,
  loose = true
): readonly Place[] => placesIn(group(shapes, columns, loose));
