import type { Fill } from "./arrange.ts";
import { FRAME_LINES } from "./arrange.ts";
import type { Card, Room, Written } from "./layout.ts";
import { EDGE, fillOf, GAP, previewOf } from "./shape.ts";

/*
 * The pinned notes are placed on their own, in rows of equal cards. The rest of
 * the grid gives a longer text more room, so a card would change its size and
 * its neighbours whenever it moves. Somebody who puts texts in order by hand
 * looks for them by place, and expects the others to stay as they are.
 */

/** Columns that a pinned card takes, at least. */
const NARROWEST = 3;
/** Lines of text it shows. The row follows the longest one in it. */
const MOST_LINES = 5;

export interface PinnedRow {
  readonly cards: readonly Card[];
  readonly lines: number;
  /** In lines, from the top of the pinned ones. */
  readonly top: number;
}
export interface PinnedRows {
  /** Lines that all of them take. */
  readonly lines: number;
  readonly rows: readonly PinnedRow[];
  /** How many go in one row. */
  readonly size: number;
}

const measured = new WeakMap<
  Written,
  { readonly fill: Fill; readonly room: Room; readonly size: number }
>();

const measure = (note: Written, room: Room, size: number) => {
  const known = measured.get(note);
  if (known?.room === room && known.size === size) {
    return known.fill;
  }
  const width = (room.columns / size) * room.column - GAP - 2 * EDGE;
  const fill = fillOf(previewOf(note), width, room.widthOf);
  measured.set(note, { fill, room, size });
  return fill;
};

/** Where the cards of these **Notes** go, in the order they have. */
export const pinnedRows = (
  notes: readonly Written[],
  room: Room
): PinnedRows => {
  const size = Math.max(1, Math.floor(room.columns / NARROWEST));
  const span = room.columns / size;
  const rows: PinnedRow[] = [];
  let top = 0;
  for (let start = 0; start < notes.length; start += size) {
    const fills = notes
      .slice(start, start + size)
      .map((note) => measure(note, room, size));
    const lines = Math.min(
      MOST_LINES,
      Math.max(...fills.map((fill) => fill.lines))
    );
    const above = top;
    rows.push({
      cards: fills.map(({ title }, at) => ({
        column: at * span,
        id: notes[start + at]?.id ?? "",
        index: start + at,
        lines,
        span,
        title,
        top: above,
      })),
      lines,
      top,
    });
    top += lines + FRAME_LINES;
  }
  return { lines: top, rows, size };
};
