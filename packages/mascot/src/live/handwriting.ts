import { clamp, ease, pulse, TURN } from "./curves.ts";

/**
 * One continuous scribble: a tall loop and a pair of shorter arches. The tip of
 * the pencil, the ink and the eyes read the same path, so they never drift.
 */
const START = [31, 97] as const;
const CURVES = [
  [36, 96, 43, 86, 39, 89],
  [36, 90, 33, 99, 39, 96],
  [43, 94, 45, 90, 43, 94],
  [41, 98, 44, 97, 48, 93],
  [53, 89, 47, 97, 51, 95],
  [55, 93, 56, 90, 56, 94],
  [56, 98, 61, 94, 65, 94],
  [68, 93, 70, 94, 71, 95],
] as const;
const STEPS = 64;

const cubic = (t: number, a: number, b: number, c: number, d: number) => {
  const k = 1 - t;
  return k * k * k * a + 3 * k * k * t * b + 3 * k * t * t * c + t * t * t * d;
};

/** A point of the line, from its start at 0 to its end at 1. */
const pointAt = (along: number): readonly [number, number] => {
  const index = Math.min(CURVES.length - 1, Math.floor(along * CURVES.length));
  const t = along * CURVES.length - index;
  const [x1, y1, x2, y2, x, y] = CURVES[index] ?? CURVES[0];
  const before = CURVES[index - 1];
  const [x0, y0] = before ? [before[4], before[5]] : START;
  return [cubic(t, x0, x1, x2, x), cubic(t, y0, y1, y2, y)];
};

/** Where the pencil is `t` seconds after he starts to write. */
export const handwriting = (t: number) => {
  const stroke = clamp((t - 0.28) / 2.08);
  const along = stroke - 0.017 * Math.sin(stroke * TURN * 4);
  const [tipX, tipY] = pointAt(along);
  const lift = pulse(t, 2.42, 0.83);
  const back = ease((t - 2.58) / 0.61);
  const x = tipX + (START[0] - tipX) * back;
  const y = tipY + (START[1] - tipY) * back - 6 * lift;
  return {
    along,
    angle: (94 - y) / 5,
    back,
    lift,
    sweep: (x - START[0]) / 40,
    x,
    y,
  };
};

/** The ink left so far. */
export const inkUntil = (along: number) =>
  Array.from({ length: STEPS + 1 }, (_, i) => pointAt((along * i) / STEPS));
