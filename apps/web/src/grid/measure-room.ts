import { Effect, Queue, Stream } from "effect";
import { Mount } from "effect/ui";
import type { Room } from "./layout.ts";
import type { Weight } from "./shape.ts";
import { columnsIn, GAP } from "./shape.ts";

/** The room for the grid, and how much of it shows at a time. */
export interface Measured {
  /** The height of what shows, in rem. */
  readonly height: number;
  /** One rem, in pixels. */
  readonly rem: number;
  readonly room: Room;
}

/** Waits this long for the font, which decides where each line breaks. */
const FONT_MILLIS = 400;
const SAMPLE = 100;
const WEIGHTS: readonly Weight[] = [400, 500, 700];

const fontsReady = (family: string) =>
  // Without the font, the letters of the one in its place are measured.
  Promise.allSettled(
    WEIGHTS.map((weight) => document.fonts.load(`${weight} 1rem ${family}`))
  );

/** Measures each character once. Kerning is too small to break a line. */
const lettersOf = (family: string): Room["widthOf"] => {
  const context = document.createElement("canvas").getContext("2d");
  const widths = new Map<string, number>();
  return (character, weight) => {
    const key = `${weight}${character}`;
    const known = widths.get(key);
    if (known !== undefined) {
      return known;
    }
    let width = 0.5;
    if (context) {
      context.font = `${weight} ${SAMPLE}px ${family}`;
      width = context.measureText(character).width / SAMPLE;
    }
    widths.set(key, width);
    return width;
  };
};

/**
 * Goes on what scrolls the grid. Its first child, as wide as the cards may be
 * and one rem high, tells the width and when the size of the text changes.
 */
export const MeasureRoom = Mount.makeStream(
  "MeasureRoom",
  {},
  (scroller: HTMLElement) =>
    Stream.callback<Measured>(
      Effect.fnUntraced(function* (queue) {
        const ruler = scroller.firstElementChild;
        if (!ruler) {
          return;
        }
        const { fontFamily } = getComputedStyle(scroller);
        let room: Room | undefined;
        let letters = lettersOf(fontFamily);
        let at = "";
        const measure = () => {
          const { height: rem, width } = ruler.getBoundingClientRect();
          if (rem === 0 || width === 0) {
            return;
          }
          const key = [width, rem].join();
          if (!room || room.widthOf !== letters || key !== at) {
            at = key;
            const columns = columnsIn(width / rem);
            const column = (width / rem + GAP) / Math.max(columns, 1);
            room = { column, columns, widthOf: letters };
          }
          Queue.offerUnsafe(queue, {
            height: scroller.clientHeight / rem,
            rem,
            room,
          });
        };
        const ready = fontsReady(fontFamily);
        const inTime = yield* Effect.promise(() => ready).pipe(
          Effect.timeoutOption(FONT_MILLIS)
        );
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            const observer = new ResizeObserver(measure);
            observer.observe(scroller);
            observer.observe(ruler);
            return observer;
          }),
          (observer) => Effect.sync(() => observer.disconnect())
        );
        if (inTime._tag === "None") {
          yield* Effect.promise(() => ready);
          letters = lettersOf(fontFamily);
          measure();
        }
      })
    )
);
