import type { NoteText } from "@pingo/domain";
import type { Fill, Shape } from "./arrange.ts";
import { NARROWEST, WIDEST } from "./arrange.ts";

/*
 * Measures in rem, so that everything follows the size of the text. A line of
 * text is as tall in a title, in a short note and in a long one. The frame and
 * the gap of a card take a whole number of lines, `FRAME_LINES`.
 */
export const LINE = 1.5;
export const COLUMN = 7.25;
export const GAP = 0.75;
/** The room on each side of the text, with the border. */
const EDGE = 1.0625;
const SIZE = 0.9375;
const TITLE_SIZE = 1.0625;
const BRIEF_SIZE = 1.1875;

const MOST_TITLE_LINES = 2;
/** More than any card shows. */
const PREVIEW = 1400;
/** A note this short, without a title, is all there is to see. */
const BRIEF = 70;

const BLANK_LINES = /\n(?:[^\S\n]*\n)+/gu;
const BREAKS = /\r\n?/gu;
const PIECES = /\S+|[^\S\n]+/gu;

/** What a card shows of a **Note**. Never used for copying. */
export interface Preview {
  /** Short enough for larger letters. */
  readonly brief: boolean;
  readonly start: string;
  readonly title: string;
}

/** The start of a text as it was written, without its empty lines. */
export const previewOf = ({ body, title }: NoteText): Preview => {
  const start = body
    .slice(0, PREVIEW)
    .replace(BREAKS, "\n")
    .replace(BLANK_LINES, "\n")
    .trim();
  const name = title.trim();
  return {
    brief: name === "" && start.length <= BRIEF && !start.includes("\n"),
    start,
    title: name,
  };
};

/** How heavy the letters of a title, a short note and any other text are. */
export type Weight = 400 | 500 | 700;

/** The width of a character, in the size of its text. */
export type WidthOf = (character: string, weight: Weight) => number;

/** Words and the spaces between them, one after the other, for each line. */
type Line = readonly { readonly blank: boolean; readonly width: number }[];

const linesOf = (
  written: string,
  size: number,
  weight: Weight,
  widthOf: WidthOf
): readonly Line[] =>
  written === ""
    ? []
    : written.split("\n").map((line) =>
        Array.from(line.matchAll(PIECES), ([piece]) => {
          let width = 0;
          for (const character of piece) {
            width += widthOf(character, weight);
          }
          return { blank: piece.trim() === "", width: width * size };
        })
      );

/** Breaks lines where the browser does: between words, or inside a long one. */
const wrap = (lines: readonly Line[], width: number) => {
  let count = 0;
  let written = 0;
  for (const line of lines) {
    count += 1;
    let used = 0;
    for (const piece of line) {
      if (piece.blank || used + piece.width <= width) {
        used += piece.width;
      } else if (piece.width <= width) {
        count += 1;
        used = piece.width;
      } else {
        const total = (used > 0 ? width : 0) + piece.width;
        count += Math.ceil(total / width) - 1;
        used = piece.width % width;
      }
      written += piece.width;
    }
  }
  return { count, written };
};

/** How many columns fit in this width, in rem. */
export const columnsIn = (width: number) =>
  Math.max(1, Math.floor((width + GAP) / COLUMN));

/** The text of a **Note** at every width a card can have. */
export const shapeOf = (
  { brief, start, title }: Preview,
  /** Of one column with its gap, in rem. */
  column: number,
  /** Of the whole grid, where cards are stacked. */
  columns: number,
  widthOf: WidthOf
): Shape => {
  const name = linesOf(title, TITLE_SIZE, 700, widthOf);
  const text = brief
    ? linesOf(start, BRIEF_SIZE, 500, widthOf)
    : linesOf(start, SIZE, 400, widthOf);
  const at: Fill[] = [];
  const spans = Array.from(
    { length: WIDEST - NARROWEST + 1 },
    (_, index) => NARROWEST + index
  );
  for (const span of columns < 2 * NARROWEST ? [columns] : spans) {
    const width = span * column - GAP - 2 * EDGE;
    const above = wrap(name, width);
    const below = wrap(text, width);
    const heading = Math.min(above.count, MOST_TITLE_LINES);
    const lines = Math.max(1, heading + below.count);
    at[span] = {
      ink: Math.min(1, (above.written + below.written) / (lines * width)),
      lines,
      title: heading,
    };
  }
  return { at };
};
