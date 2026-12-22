import type { Pass } from "./route.ts";

/** How Pingo gets from one place to another. Plain numbers, no page. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

const { abs, cos, hypot, max, min, PI, sin, sign } = Math;

export const clamp = (value: number, low = 0, high = 1) =>
  max(low, min(high, value));

export const mix = (from: number, to: number, amount: number) =>
  from + (to - from) * amount;

/** Goes from 0 to 1 with no jolt at either end. */
export const smooth = (t: number) => {
  const u = clamp(t);
  return u * u * u * (u * (u * 6 - 15) + 10);
};

/** Comes down on a place, instead of sliding into it. In pixels a second, and
 * less after a short hop. */
const TOUCHDOWN = 520;
/** Where in the flight a loop begins, and how much of the flight it takes. */
const LOOP = { begins: 0.26, takes: 0.52 };
const EPSILON = 1 / 240;

export interface Leg {
  readonly from: Point;
  /** How far to the side he goes around something, in pixels. */
  readonly lane: number;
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
  return clamp(0.4 + distance / 2800, 0.48, 0.98);
};

/**
 * Where he is after `u` of the leg, from 0 to 1. The end may move while he
 * flies: whatever it is at that moment, he arrives exactly there.
 */
const placeAt = (leg: Leg, to: Point, u: number) => {
  const { from, lane, loops, rise: jump, seconds, velocity } = leg;
  const u2 = u * u;
  const u3 = u2 * u;
  const across = to.x - from.x;
  const distance = hypot(across, to.y - from.y);
  const down = min(TOUCHDOWN, 150 + distance * 1.5);
  const along = (a: number, va: number, b: number, vb: number) =>
    (2 * u3 - 3 * u2 + 1) * a +
    (u3 - 2 * u2 + u) * seconds * va +
    (3 * u2 - 2 * u3) * b +
    (u3 - u2) * seconds * vb;

  // He rises before he comes down, and drifts to the side when he falls.
  const bump = 16 * u2 * (1 - u) * (1 - u);
  const rise = jump * min(210, 46 + distance * 0.2);
  const drift = lane ? 0 : clamp(260 - abs(across), 0, 260) * 0.34;
  const side = sign(across) || 1;

  const angle = 2 * PI * loops * smooth((u - LOOP.begins) / LOOP.takes);
  const radius = loops > 0 ? min(120, 34 + distance * 0.09) : 0;
  return {
    turn: (side * angle * 180) / PI,
    x:
      along(from.x, velocity.x, to.x, 0) +
      lane * bump +
      side * (radius * sin(angle) - drift * bump * sin(2 * PI * u)),
    y:
      along(from.y, velocity.y, to.y, down) -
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

/** How much of the start is left at a moment of the way. */
const stay = (u: number) => 1 - u * u * (3 - 2 * u);

/** In how many places a way is looked at before he takes it. */
const LOOKS = 14;
/** A little text on a straight way is better than a long way around. */
const AROUND = 1.6;

/**
 * The side to go around, out of the ones there are, so that he covers as little
 * as he can. `under` says how much of him would be over something at a point.
 */
export const clearLane = (
  leg: Leg,
  to: Point,
  {
    right,
    room,
    speed,
    under,
  }: {
    readonly right: number;
    /** How near to the edges he can go. */
    readonly room: number;
    /** How fast the screen he starts from moves down the page. */
    readonly speed: number;
    readonly under: (point: Point) => number;
  }
) => {
  const middle = (leg.from.x + to.x) / 2;
  const sides = [room, right - room, right * 0.3, right * 0.7];
  let best = { cost: Number.POSITIVE_INFINITY, lane: 0 };
  for (const lane of [0, ...sides.map((side) => side - middle)]) {
    let cost = (abs(lane) / right) * AROUND;
    for (let look = 1; look < LOOKS; look += 1) {
      const u = look / LOOKS;
      const { x, y } = placeAt({ ...leg, lane }, to, u);
      const isOut = x < room * 0.6 || x > right - room * 0.6;
      const moved = speed * leg.seconds * u * stay(u);
      cost += under({ x, y: y + moved }) + (isOut ? 0.6 : 0);
    }
    if (cost < best.cost) {
      best = { cost, lane };
    }
  }
  return best.lane;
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
