import { guide } from "../guide.ts";
import type { Life } from "./life.ts";
import { clamp } from "./path.ts";

/** He leaves this much ahead: a flight takes about as long. */
const LEAD_SECONDS = 0.5;
const LONGEST_LEAD = 0.3;
/** The scroll has stopped when nothing came for this long. */
const STILL_MILLIS = 140;
/** This much scroll at once, in screens, is a jump and not a scroll. */
const JUMP = 0.2;

/** The speed is the one of the last moments. */
const RECENT_MILLIS = 150;
/** A scroll that has only begun has no speed to speak of yet. */
const SOON_MILLIS = 60;

interface Sample {
  readonly at: number;
  readonly scroll: number;
}

/** Who goes through the page, and how fast. What the page scrolls by itself
 * does not count. */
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
  let recent: Sample[] = [last];
  /** Pixels a second, down the page. */
  let speed = 0;
  /** Where they were going when they last stopped: down is 1, and up is -1. */
  let heading = 0;
  let isResting = true;
  /** When they began to go, without a stop since. */
  let beganAt = 0;
  let endRest: (() => void) | undefined;
  life.onEnd(() => {
    if (guide.isOn) {
      guide.goTheirWay();
    }
  });

  /**
   * Over the last moments and not over the last frame, because a busy device
   * tells of two frames at once and then of none.
   */
  const speedNow = (now: Sample) => {
    recent.push(now);
    recent = recent.filter(({ at }) => now.at - at <= RECENT_MILLIS);
    const [first] = recent;
    const passed = now.at - (first?.at ?? now.at);
    return first && passed > 0
      ? ((now.scroll - first.scroll) * 1000) / Math.max(passed, SOON_MILLIS)
      : speed;
  };

  return {
    /** What to call before anything asks how fast they go. */
    follow: () => {
      const now = { at: performance.now(), scroll: scroll() };
      const passed = Math.max(8, now.at - last.at);
      const moved = now.scroll - last.scroll;
      last = now;
      if (isResting) {
        beganAt = now.at;
      }
      isResting = false;
      if (Math.abs(moved) > height() * JUMP && !guide.isOn) {
        // Whoever jumps is there already.
        speed = 0;
        recent = [];
        heading = 0;
      } else if (guide.isOn || passed > STILL_MILLIS) {
        // The page scrolls, or nobody did until now.
        speed = 0;
        recent = [now];
      } else {
        speed = speedNow(now);
        heading = Math.sign(moved) || heading;
      }
      endRest?.();
      endRest = life.later(STILL_MILLIS, () => {
        speed = 0;
        isResting = true;
        onRest();
      });
    },
    get heading() {
      return heading;
    },
    /** Whether nothing has scrolled for a moment. */
    get isResting() {
      return isResting;
    },
    /** For how many seconds they have been going without a stop. */
    get goesFor() {
      return isResting ? 0 : (performance.now() - beganAt) / 1000;
    },
    get isTaken() {
      return guide.isOn;
    },
    /** How far ahead of them he goes, in pixels. */
    get lead() {
      const most = LONGEST_LEAD * height();
      return guide.isOn ? 0 : clamp(speed * LEAD_SECONDS, -most, most);
    },
    /** Pixels a second by their own will. */
    get speed() {
      return guide.isOn ? 0 : speed;
    },
  };
};

export type Reader = ReturnType<typeof makeReader>;
