import { ScrollTrigger } from "gsap/ScrollTrigger";

/**
 * Something that happens once, by the clock, when the reader gets there. It
 * waits at its first moment, and goes back to it when the reader goes above it.
 */
export const cue = (
  trigger: Element,
  make: () => Animation[],
  { onStart, start = "top 84%" }: { onStart?: () => void; start?: string } = {}
) => {
  let played: Animation[] = [];
  let hasStarted = false;
  const clear = () => {
    for (const animation of played) {
      animation.cancel();
    }
    played = [];
  };
  const wait = () => {
    clear();
    hasStarted = false;
    played = make();
    for (const animation of played) {
      animation.pause();
    }
  };
  const go = () => {
    if (hasStarted) {
      return;
    }
    hasStarted = true;
    for (const animation of played) {
      animation.play();
    }
    onStart?.();
  };
  wait();
  const watch = ScrollTrigger.create({
    onEnter: go,
    onLeaveBack: wait,
    onRefresh: () => {
      // In another size, it falls from another height.
      if (!hasStarted) {
        wait();
      }
    },
    start,
    trigger,
  });
  return () => {
    watch.kill();
    clear();
  };
};

export interface Drop {
  readonly delay?: number;
  /** How far up it comes from, in pixels. */
  readonly from: number;
  readonly turn?: number;
}

const DOWN = "cubic-bezier(0.45, 0, 0.9, 0.55)";
const UP = "cubic-bezier(0.1, 0.45, 0.5, 1)";

/** Falls with its own weight, bounces twice and stays. */
export const drop = (
  element: Element,
  { delay = 0, from, turn = 0 }: Drop
): Animation => {
  const at = (up: number, angle: number) =>
    `translateY(${-up}px) rotate(${angle}deg)`;
  return element.animate(
    [
      { easing: DOWN, opacity: 0, transform: at(from, turn) },
      { offset: 0.2, opacity: 1 },
      { easing: UP, offset: 0.5, transform: at(0, turn * 0.12) },
      { easing: DOWN, offset: 0.66, transform: at(from * 0.05, turn * -0.14) },
      { easing: UP, offset: 0.81, transform: at(0, turn * 0.04) },
      { easing: DOWN, offset: 0.9, transform: at(from * 0.012, 0) },
      { opacity: 1, transform: at(0, 0) },
    ],
    { delay, duration: 520 + from * 0.62, fill: "backwards" }
  );
};
