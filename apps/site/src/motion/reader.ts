import type { Life } from "./life.ts";
import { clamp } from "./path.ts";

/** He leaves this much ahead: a flight takes about as long. */
const LEAD_SECONDS = 0.5;
const LONGEST_LEAD = 0.3;
/** The scroll has stopped when nothing came for this long. */
const STILL_MILLIS = 140;
/** This much scroll at once, in screens, is a jump and not a scroll. */
const JUMP = 0.2;
/** A scroll of the page itself is over by then, whatever happened to it. */
const TAKEN_MILLIS = 1400;
/** Keys that scroll a page. */
const GOES = /^(?:Arrow(?:Up|Down)|End|Home|Page(?:Up|Down)|Tab| )$/u;

/**
 * Who goes through the page, and how fast. The page may take them somewhere,
 * but only until they go somewhere themselves.
 */
export const makeReader = (
  life: Life,
  {
    height,
    onRest,
    scroll,
  }: {
    readonly height: () => number;
    /** The scroll has stopped. */
    readonly onRest: () => void;
    readonly scroll: () => number;
  }
) => {
  let last = { at: performance.now(), scroll: scroll() };
  /** Pixels a second, down the page. */
  let speed = 0;
  /** Where they were going when they last stopped: down is 1, and up is -1. */
  let heading = 0;
  let isTaken = false;
  /** How often they went somewhere by themselves. */
  let turns = 0;
  let endRest: (() => void) | undefined;
  let endTaken: (() => void) | undefined;

  const release = () => {
    endTaken?.();
    isTaken = false;
  };
  const goes = () => {
    turns += 1;
    release();
  };
  for (const kind of ["wheel", "touchmove"] as const) {
    life.on(window, kind, goes, { passive: true });
  }
  life.on(window, "keydown", (event) => {
    const { target } = event;
    const isWriting = target instanceof HTMLTextAreaElement;
    if (GOES.test(event.key) && !isWriting) {
      goes();
    }
  });
  life.on(document, "scrollend", release);

  return {
    /** What to call before anything asks how fast they go. */
    follow: () => {
      const now = { at: performance.now(), scroll: scroll() };
      const passed = Math.max(8, now.at - last.at);
      const moved = now.scroll - last.scroll;
      last = now;
      if (Math.abs(moved) > height() * JUMP && !isTaken) {
        // Whoever jumps is there already.
        goes();
        speed = 0;
        heading = 0;
      } else if (isTaken || passed > STILL_MILLIS) {
        // The page scrolls, or nobody did until now.
        speed = 0;
      } else {
        const recent = Math.min(1, passed / 150);
        speed += ((moved * 1000) / passed - speed) * recent;
        heading = Math.sign(moved) || heading;
      }
      endRest?.();
      endRest = life.later(STILL_MILLIS, () => {
        speed = 0;
        onRest();
      });
    },
    get heading() {
      return heading;
    },
    get isTaken() {
      return isTaken;
    },
    /** How far ahead of them he goes, in pixels. */
    get lead() {
      const most = LONGEST_LEAD * height();
      return isTaken ? 0 : clamp(speed * LEAD_SECONDS, -most, most);
    },
    /** Says from now on whether they went somewhere by themselves. */
    leaves: () => {
      const before = turns;
      const from = scroll();
      return () =>
        turns !== before ||
        (!isTaken && Math.abs(scroll() - from) > height() * JUMP);
    },
    /** Pixels a second by their own will. */
    get speed() {
      return isTaken ? 0 : speed;
    },
    /** Shows them something, and lets go at the first sign of a will. */
    takeTo: (place: Element) => {
      isTaken = true;
      endTaken = life.later(TAKEN_MILLIS, release);
      place.scrollIntoView({ behavior: "smooth", block: "end" });
    },
  };
};

export type Reader = ReturnType<typeof makeReader>;
