import type { AvatarStateDefinition } from "open-bot-avatar";
import type { Gesture } from "../gestures.ts";
import { timingOf } from "../gestures.ts";
import { clamp, ease, pulse } from "./curves.ts";
import { handwriting } from "./handwriting.ts";

type Context = Parameters<AvatarStateDefinition["pose"]>[0];
type Pose = ReturnType<Context["rest"]>;
type PoseAt = (
  context: Context,
  age: number,
  gesture: Gesture
) => Partial<Pose>;

/** Seconds that the last small movements take to fade before a still pose. */
const SETTLE = 0.4;

/**
 * Breathing, blinking and looking around. They fade as the gesture reaches its
 * still pose, or he could stop with his eyes half closed.
 */
const alive = (
  context: Context,
  age: number,
  gesture: Gesture,
  pace?: number
): Pose => {
  const { base } = context;
  const rest = context.rest(pace);
  const amount = ease((timingOf(gesture).still - age) / SETTLE);
  const between = (
    key: "gazeX" | "gazeY" | "lift" | "pitch" | "roll" | "yaw"
  ) => base[key] + (rest[key] - base[key]) * amount;
  return {
    ...rest,
    blink: rest.blink * amount,
    gazeX: between("gazeX"),
    gazeY: between("gazeY"),
    lift: between("lift"),
    pitch: between("pitch"),
    roll: between("roll"),
    sx: 1 + (rest.sx - 1) * amount,
    sy: 1 + (rest.sy - 1) * amount,
    yaw: between("yaw"),
  };
};

/** One breath of the nap, from the end of the yawn on. */
export const breath = (t: number) => {
  const phase = Math.max(0, t - 1.5) % 3.7;
  return phase < 1.5 ? ease(phase / 1.5) : 1 - ease((phase - 1.5) / 2.2);
};
export const yawn = (t: number) => pulse(t, 0.15, 1.35);
/** How closed the eye is that winks. */
export const winkAt = (t: number) =>
  ease((t - 0.23) / 0.13) * (1 - ease((t - 0.65) / 0.15));

const waiting: PoseAt = (context, age, gesture) => {
  const sigh = pulse(age, 0.5, 2.2);
  return {
    ...alive(context, age, gesture, 1.25),
    gazeX: -0.8 + 0.4 * sigh,
    gazeY: -0.64 + 0.74 * sigh,
    pitch: 0.29 - 0.19 * sigh,
    roll: -6 + 3 * sigh,
    sx: 1.02 + 0.04 * sigh,
    sy: 0.97 - 0.06 * sigh,
    yaw: -0.45 + 0.12 * sigh,
  };
};

/** Each gesture as numbers, from prototypes/pingo-motion.js and pingo-states.js. */
export const poses: Record<Gesture, PoseAt> = {
  blocked: (context, age, gesture) => {
    const flinch = pulse(age, 0.12, 0.36);
    const settle = pulse(age, 0.37, 0.54);
    return {
      ...alive(context, age, gesture, 1.25),
      gazeX: 0.64,
      gazeY: -0.55,
      lift: -4 * flinch,
      pitch: 0.24,
      roll: -5 - 5 * flinch + 3 * settle,
      sx: 1 - 0.04 * flinch + 0.04 * settle,
      sy: 1 + 0.06 * flinch - 0.05 * settle,
      yaw: -0.15,
    };
  },
  copied: ({ base }, age) => {
    const tilt = pulse(age, 0.11, 0.82);
    return {
      ...base,
      lift: -2 * tilt,
      roll: -10 * tilt,
      yaw: -0.26 - 0.1 * tilt,
    };
  },
  done: (context, age, gesture) => {
    const squash = pulse(age, 0.12, 0.36) + 0.72 * pulse(age, 0.97, 0.23);
    const up = clamp((age - 0.37) / 0.65);
    const hop = 4 * up * (1 - up);
    return {
      ...alive(context, age, gesture),
      lift: -13 * hop,
      roll: 6 * squash - 12 * hop,
      sx: 1 + 0.1 * squash - 0.03 * hop,
      sy: 1 - 0.15 * squash + 0.035 * hop,
    };
  },
  flight: (context, age, gesture) => ({
    ...alive(context, age, gesture),
    gazeX: 0.6,
    gazeY: -0.25,
    lift: -1.5 * context.wave(1.8),
    roll: -9 + context.wave(1.8) * 4,
  }),
  glance: ({ base }, age) => {
    const look = ease((age - 0.06) / 0.2) * (1 - ease((age - 0.76) / 0.3));
    // Small as he is in a header, the whole face has to turn.
    return {
      ...base,
      gazeX: base.gazeX + (1 - base.gazeX) * look,
      gazeY: base.gazeY + (0.95 - base.gazeY) * look,
      pitch: base.pitch - 0.34 * look,
      roll: base.roll + 6 * look,
      yaw: base.yaw + 0.48 * look,
    };
  },
  idle: (context, age) => {
    const rest = context.rest();
    // One curious lean on an empty page before he dozes off.
    const peek = pulse(age, 10, 1.8) * context.sway;
    const look = pulse(age, 9.82, 1.8) * context.sway;
    return {
      ...rest,
      gazeX: rest.gazeX * (1 - look) - look,
      gazeY: rest.gazeY * (1 - look) + 0.6 * look,
      roll: rest.roll - 10 * peek,
      yaw: rest.yaw - 0.27 * peek,
    };
  },
  look: waiting,
  nap: ({ base }, age) => {
    const inhale = breath(age);
    const stretch = yawn(age);
    const settle = pulse(age, 1.28, 0.5);
    return {
      ...base,
      blink: 1,
      pitch: -0.24 + 0.15 * inhale + 0.49 * stretch,
      roll: 9 - 12 * stretch - 3 * inhale,
      sx: 1.08 - 0.046 * inhale - 0.125 * stretch + 0.014 * settle,
      sy: 0.82 + 0.09 * inhale + 0.22 * stretch - 0.024 * settle,
      yaw: -0.26,
    };
  },
  rest: ({ base }) => base,
  saved: ({ base }, age) => {
    const dip = pulse(age, 0.12, 0.36);
    const hop = pulse(age, 0.37, 0.54);
    const land = pulse(age, 0.81, 0.23);
    return {
      ...base,
      lift: -7 * hop,
      pitch: 0.18 - 0.32 * dip + 0.12 * hop,
      roll: -4 - 5 * hop,
      sx: 1 + 0.065 * dip - 0.028 * hop + 0.035 * land,
      sy: 1 - 0.11 * dip + 0.05 * hop - 0.06 * land,
    };
  },
  waiting,
  working: (context, age, gesture) => {
    const follow = pulse(age % 3.7, 0.12, 1.8);
    return {
      ...alive(context, age, gesture),
      gazeX: 0.82,
      gazeY: -0.6 - 0.4 * follow,
      lift: -2 * follow,
      pitch: 0.24 + 0.19 * follow,
      roll: 3 + 3 * follow,
      yaw: -0.13 + 0.17 * follow,
    };
  },
  writing: ({ base }, age) => {
    const { angle, lift, sweep } = handwriting(age);
    // The eyes are a little ahead of the tip.
    const { sweep: lead } = handwriting(age + 0.09);
    return {
      ...base,
      blink: pulse(age, 2.62, 0.23),
      gazeX: 2 * lead - 1,
      gazeY: 0.96 - 0.48 * lift,
      pitch: 0.38 * lift - 0.42 + 0.07 * angle,
      roll: -7 + 13 * sweep + 1.7 * angle,
      sx: 1.016 - 0.012 * angle,
      sy: 0.976 + 0.022 * angle + 0.04 * lift,
      yaw: -0.46 + sweep * 0.46,
    };
  },
};
