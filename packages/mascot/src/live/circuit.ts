import { calm } from "../calm.ts";
import { timingOf } from "../gestures.ts";
import type { Performance, Stage } from "../stage.ts";

/**
 * One circuit: he leaves by the right edge and glides back from the left one.
 * Positions are percentages of the scene. From prototypes/capture.html.
 */
interface Point {
  /** When he gets there, from 0 to 1. */
  readonly at: number;
  readonly opacity: number;
  readonly scale: number;
  readonly turn: number;
  readonly x: number;
  readonly y: number;
}
const point = (
  at: number,
  [x, y]: readonly [number, number],
  turn: number,
  scale: number,
  opacity = 1
): Point => ({ at, opacity, scale, turn, x, y });

const HOME = point(0, [0, 0], 0, 1);
/** Whoever taps again in the air joins the circuit here. */
const CLIMB = point(0.23, [42, -36], -10, 1);
const START = [HOME, point(0.07, [-1, 3], 4, 0.98), CLIMB];
const REST = [
  point(0.32, [65, -63], -14, 0.94, 0),
  // He crosses from one edge to the other while nobody can see him.
  point(0.33, [-105, 30], 6, 0.74, 0),
  point(0.45, [-81, 14], 5, 0.8),
  point(0.63, [-49, -14], -4, 0.91),
  point(0.82, [-14, -18], 8, 1),
  point(0.94, [-2, 2], 4, 1),
  { ...HOME, at: 1 },
];
const STEPS = 12;

/** Joins the points with a curve, so he never turns at an angle. */
const smooth = (route: readonly Point[]): Keyframe[] => {
  const frames: Keyframe[] = [];
  for (const [index, from] of route.entries()) {
    const to = route[index + 1];
    if (!to) {
      break;
    }
    const before = route[index - 1];
    const after = route[index + 2];
    const previous = before && before.opacity > 0 ? before : from;
    const next = after && after.opacity > 0 ? after : to;
    for (let step = 0; step < STEPS; step += 1) {
      const t = step / STEPS;
      const along = (key: "scale" | "turn" | "x" | "y") => {
        const leaving = (to[key] - previous[key]) / 2;
        const coming = (next[key] - from[key]) / 2;
        return (
          from[key] +
          (to[key] - from[key]) * t * t * (3 - 2 * t) +
          t * (1 - t) * ((1 - t) * leaving - t * coming)
        );
      };
      frames.push({
        offset: from.at + (to.at - from.at) * t,
        opacity: from.opacity + (to.opacity - from.opacity) * t,
        transform: `translate(${along("x")}%, ${along("y")}%) rotate(${along("turn")}deg) scale(${along("scale")})`,
      });
    }
  }
  return [...frames, { offset: 1, opacity: 1, transform: "none" }];
};

/** How he joins a new circuit in the air, and how he comes home when it ends. */
export interface Turns {
  readonly home: () => { readonly duration: number; readonly easing: string };
  readonly join: () => string;
}

/** Flies `plane` around whenever the Pingo of `part` takes flight. */
export const followFlights = (
  plane: HTMLElement,
  stage: Stage,
  part: string,
  { home, join }: Turns
) => {
  let animation: Animation | undefined;
  let flight = 0;
  const isInAir = () => animation?.playState === "running";
  /** From exactly where it is, even halfway through another movement. */
  const go = (frames: Keyframe[], options: KeyframeAnimationOptions) => {
    const before = animation;
    animation = plane.animate(frames, options);
    before?.cancel();
  };
  const here = () => {
    const { opacity, transform } = getComputedStyle(plane);
    return { opacity, transform };
  };

  return stage.watch(part, ({ gesture, moving, turn }: Performance) => {
    if (gesture === "flight" && moving && turn !== flight && !calm.matches) {
      flight = turn;
      const duration = timingOf("flight").still * 1000;
      go(
        isInAir()
          ? [
              { ...here(), easing: join(), offset: 0 },
              ...smooth([CLIMB, ...REST]),
            ]
          : smooth([...START, ...REST]),
        { duration }
      );
    } else if (gesture !== "flight" && isInAir()) {
      go([here(), { opacity: 1, transform: "none" }], {
        ...home(),
        ...(calm.matches && { duration: 0 }),
      });
    }
  });
};
