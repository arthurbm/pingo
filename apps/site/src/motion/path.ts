import type { Pass } from "./route.ts";

/** How Pingo gets from one place to another. Plain numbers, no page. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

const { cos, hypot, max, min, PI, sin, sign } = Math;

export const clamp = (value: number, low = 0, high = 1) =>
  max(low, min(high, value));

export const mix = (from: number, to: number, amount: number) =>
  from + (to - from) * amount;

/** Goes from 0 to 1 with no jolt at either end. */
export const smooth = (t: number) => {
  const u = clamp(t);
  return u * u * u * (u * (u * 6 - 15) + 10);
};

/** Comes down on a place, instead of sliding into it. In pixels a second. */
const TOUCHDOWN = 520;
/** Where in the flight a loop begins, and how much of the flight it takes. */
const LOOP = { begins: 0.26, takes: 0.52 };
const EPSILON = 1 / 240;

export interface Leg {
  readonly from: Point;
  /** How many loops he makes on the way. */
  readonly loops: number;
  /** How much of a jump it is: one is common, and zero goes straight. */
  readonly rise: number;
  readonly seconds: number;
  /** A way of its own across the screen, instead of a simple jump. */
  readonly tour?: readonly Pass[] | undefined;
  /** The speed he already has, so a change of mind bends the flight. */
  readonly velocity: Point;
}

export interface Moment extends Point {
  /** Degrees he has turned in a loop. */
  readonly turn: number;
  readonly vx: number;
  readonly vy: number;
}

export const secondsFor = (from: Point, to: Point) => {
  const distance = hypot(to.x - from.x, to.y - from.y);
  return clamp(0.44 + distance / 2300, 0.52, 1.15);
};

/**
 * Where he is after `u` of the leg, from 0 to 1. The end may move while he
 * flies: whatever it is at that moment, he arrives exactly there.
 */
const placeAt = (leg: Leg, to: Point, u: number) => {
  const { from, loops, rise: jump, seconds, velocity } = leg;
  const u2 = u * u;
  const u3 = u2 * u;
  const along = (a: number, va: number, b: number, vb: number) =>
    (2 * u3 - 3 * u2 + 1) * a +
    (u3 - 2 * u2 + u) * seconds * va +
    (3 * u2 - 2 * u3) * b +
    (u3 - u2) * seconds * vb;

  const across = to.x - from.x;
  const distance = hypot(across, to.y - from.y);
  // He rises before he comes down, and drifts to the side when he falls.
  const bump = 16 * u2 * (1 - u) * (1 - u);
  const rise = jump * min(210, 46 + distance * 0.2);
  const drift = clamp(260 - Math.abs(across), 0, 260) * 0.34;
  const side = sign(across) || 1;

  const angle = 2 * PI * loops * smooth((u - LOOP.begins) / LOOP.takes);
  const radius = loops > 0 ? min(120, 34 + distance * 0.09) : 0;
  return {
    turn: (side * angle * 180) / PI,
    x:
      along(from.x, velocity.x, to.x, 0) +
      side * (radius * sin(angle) - drift * bump * sin(2 * PI * u)),
    y:
      along(from.y, velocity.y, to.y, TOUCHDOWN) -
      rise * bump -
      radius * (1 - cos(angle)),
  };
};

export const momentAt = (leg: Leg, to: Point, u: number): Moment => {
  const here = placeAt(leg, to, u);
  const before = placeAt(leg, to, max(0, u - EPSILON));
  const after = placeAt(leg, to, min(1, u + EPSILON));
  const passed = (min(1, u + EPSILON) - max(0, u - EPSILON)) * leg.seconds;
  return {
    ...here,
    vx: (after.x - before.x) / passed,
    vy: (after.y - before.y) / passed,
  };
};

/** A value that arrives with a little too much energy, and settles. */
export interface Spring {
  speed: number;
  value: number;
}

/** Moves a spring by `seconds`, in steps short enough to stay calm. */
export const settle = (
  spring: Spring,
  target: number,
  seconds: number,
  { damping, stiffness }: { damping: number; stiffness: number }
) => {
  const steps = Math.ceil(seconds / 0.004);
  const step = seconds / max(1, steps);
  for (let index = 0; index < steps; index += 1) {
    spring.speed +=
      ((target - spring.value) * stiffness - spring.speed * damping) * step;
    spring.value += spring.speed * step;
  }
};
