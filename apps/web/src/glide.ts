import type { Curve, Duration } from "#motion";
import { calm, curveOf, millisOf } from "#motion";

/**
 * How an element is moved from where it was to where the page now puts it. The
 * page changes at once and only the picture travels, so nothing waits for it,
 * and a second change halfway goes on from the place on screen.
 */

/** How an element is drawn, next to how the page places it. */
export interface Look {
  readonly opacity: number;
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

/** As the page places it. */
export const HOME: Look = { opacity: 1, scale: 1, x: 0, y: 0 };

const between = (from: Look, to: Look, progress: number): Look => {
  const at = (key: keyof Look) => from[key] + (to[key] - from[key]) * progress;
  return { opacity: at("opacity"), scale: at("scale"), x: at("x"), y: at("y") };
};

const running = new WeakMap<
  Element,
  { readonly animation: Animation; readonly from: Look; readonly to: Look }
>();

/** How an element is drawn right now, also one that just left the page. */
export const lookOf = (element: Element): Look => {
  const move = running.get(element);
  if (move?.animation.playState !== "running") {
    return HOME;
  }
  const { progress } = move.animation.effect?.getComputedTiming() ?? {};
  return between(move.from, move.to, progress ?? 1);
};

/** Puts an element where the page places it. */
export const stop = (element: HTMLElement) => {
  running.get(element)?.animation.cancel();
  running.delete(element);
  element.style.removeProperty("z-index");
};

const moveOf = ({ scale, x, y }: Look) =>
  `translate(${x}px, ${y}px)${scale === 1 ? "" : ` scale(${scale})`}`;

/** Only what changes, or each card would become a picture to blend. */
const framesOf = (from: Look, to: Look): Keyframe[] => {
  const fades = from.opacity !== 1 || to.opacity !== 1;
  return [from, to].map((look) => ({
    ...(fades && { opacity: look.opacity }),
    transform: moveOf(look),
  }));
};

/** With reduced motion an element may fade and does not move. */
const inPlace = ({ opacity }: Look): Look => ({ ...HOME, opacity });

const isSame = (a: Look, b: Look) =>
  a.opacity === b.opacity && a.scale === b.scale && a.x === b.x && a.y === b.y;

/** Draws `element` like this and lets it go to its place, or `to` another. */
export const glide = (
  element: HTMLElement,
  from: Look,
  {
    above,
    curve = "out",
    delay = 0,
    duration = "move",
    to = HOME,
  }: {
    /** Where it goes over others, how far in front. */
    readonly above?: number | undefined;
    readonly curve?: Curve;
    /** Milliseconds that it stays as it is first. */
    readonly delay?: number;
    readonly duration?: Duration;
    readonly to?: Look;
  } = {}
): Animation | undefined => {
  const [start, end] = calm.matches ? [inPlace(from), inPlace(to)] : [from, to];
  const before = running.get(element)?.animation;
  if (isSame(start, end)) {
    stop(element);
    return;
  }
  const animation = element.animate(framesOf(start, end), {
    delay,
    duration: millisOf(duration),
    easing: curveOf(curve),
    fill: "backwards",
  });
  running.set(element, { animation, from: start, to: end });
  before?.cancel();
  if (above !== undefined || element.style.zIndex !== "") {
    // Not one of the frames, which would keep it off the compositor.
    element.style.zIndex = `${above ?? element.style.zIndex}`;
    const lower = () => {
      if (running.get(element)?.animation === animation) {
        element.style.removeProperty("z-index");
      }
    };
    animation.addEventListener("finish", lower);
  }
  return animation;
};
