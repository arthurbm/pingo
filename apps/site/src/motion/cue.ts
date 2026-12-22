import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Life } from "./life.ts";

/**
 * Something that happens once, by the clock, when the reader gets there. It
 * waits at its first moment, and goes back to it when the reader goes above it.
 * Nothing of it exists while the reader is more than a screen away.
 */
export const cue = (
  life: Life,
  trigger: Element,
  make: () => Animation[],
  { onStart, start = "top 84%" }: { onStart?: () => void; start?: string } = {}
) => {
  let waiting: Animation[] = [];
  let hasStarted = false;
  const clear = () => {
    for (const animation of waiting) {
      animation.cancel();
    }
    waiting = [];
  };
  const wait = () => {
    clear();
    hasStarted = false;
    waiting = make();
    for (const animation of waiting) {
      animation.pause();
    }
  };
  const go = () => {
    if (hasStarted) {
      return;
    }
    if (waiting.length === 0) {
      waiting = make();
    }
    hasStarted = true;
    for (const animation of waiting) {
      animation.play();
    }
    onStart?.();
  };
  const near = ScrollTrigger.create({
    onEnter: wait,
    onLeaveBack: clear,
    start: "top 200%",
    trigger,
  });
  const watch = ScrollTrigger.create({
    onEnter: go,
    onLeaveBack: wait,
    onRefresh: () => {
      // In another size, it falls from another height.
      if (!hasStarted && near.progress > 0) {
        wait();
      }
    },
    start,
    trigger,
  });
  life.onEnd(() => {
    near.kill();
    watch.kill();
    clear();
  });
};

export interface Drop {
  readonly delay?: number;
  /** How far up it comes from, in pixels. */
  readonly from: number;
  readonly turn?: number;
}

/** The curves of a fall and of a bounce. */
export const DOWN = "cubic-bezier(0.45, 0, 0.9, 0.55)";
export const UP = "cubic-bezier(0.1, 0.45, 0.5, 1)";

/** How long a fall takes, and when it hits the ground. */
export const timeOf = ({ delay = 0, from }: Drop) => {
  const lasts = 430 + from * 0.62;
  return { hits: delay + lasts * 0.5, lasts };
};

/** Falls with its own weight, bounces twice and stays. */
export const drop = (element: Element, how: Drop): Animation => {
  const { delay = 0, from, turn = 0 } = how;
  const at = (up: number, angle: number) =>
    `translateY(${-up}px) rotate(${angle}deg)`;
  // A short fall still bounces.
  const back = Math.max(from * 0.05, 5);
  return element.animate(
    [
      { easing: DOWN, opacity: 0, transform: at(from, turn) },
      { offset: 0.12, opacity: 1 },
      { easing: UP, offset: 0.5, transform: at(0, turn * 0.12) },
      { easing: DOWN, offset: 0.66, transform: at(back, turn * -0.2) },
      { easing: UP, offset: 0.81, transform: at(0, turn * 0.06) },
      { easing: DOWN, offset: 0.9, transform: at(back * 0.25, 0) },
      { opacity: 1, transform: at(0, 0) },
    ],
    { delay, duration: timeOf(how).lasts, fill: "backwards" }
  );
};
