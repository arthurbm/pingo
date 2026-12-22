import type {
  AvatarDefinition,
  AvatarFrame,
  AvatarStateDefinition,
} from "open-bot-avatar";
import {
  avatarFrame,
  createAnimator,
  MOOD_MS,
  moodProgress,
} from "open-bot-avatar";
import type { Gesture } from "../gestures.ts";
import { gestureNames, timingOf } from "../gestures.ts";
import type { Performance } from "../stage.ts";
import { poses } from "./poses.ts";

/** The drop and where its eyes are, from prototypes/pingo.json. */
const pingo: AvatarDefinition = {
  body: {
    path: "M54 8C56 24 89 32 89 57C89 79 72 92 50 92C27 92 11 78 11 57C11 35 34 25 48 9C50 7 52 7 54 8Z",
  },
  eyes: { scale: 1.16, spacing: 26, x: 50, y: 53 },
  id: "pingo",
  name: "Pingo",
  version: 1,
};
const VIEW = { pitch: -0.14, yaw: 0.23 };
const DEPTH = 5;

const CALM_FRAME = 1000 / 30;
const QUICK_FRAME = 1000 / 60;
/** A display never keeps exact time: a frame this close is the one meant. */
const SLACK = 4;

type PerGesture = Record<Gesture, number>;

/** One moment of Pingo, ready to be painted at any size. */
export interface Picture {
  /** Seconds into each gesture, kept while it fades out. */
  readonly ages: PerGesture;
  readonly frame: AvatarFrame;
  /** How much of each gesture there is, from 0 to 1. */
  readonly mix: PerGesture;
}

const everyGesture = (value: (gesture: Gesture) => number) =>
  Object.fromEntries(
    gestureNames.map((gesture) => [gesture, value(gesture)])
  ) as PerGesture;

const isSlow = (gesture: Gesture) => gesture === "idle" || gesture === "nap";
const isHappy = (gesture: Gesture) =>
  gesture === "saved" || gesture === "flight" || gesture === "done";

/**
 * Moves one Pingo. It keeps its own clock, which stands still while nothing is
 * drawn, so he always goes on from exactly the pose on screen. The same actor
 * draws every copy of him in one place, such as the header of each editor.
 */
export const makeActor = ({
  isCalm,
  paint,
  target,
}: {
  readonly isCalm: () => boolean;
  readonly paint: (picture: Picture) => void;
  /** Where his eyes should look, from -1 to 1 on each axis. */
  readonly target: () => { readonly x: number; readonly y: number } | null;
}) => {
  const animator = createAnimator();
  let clock = 0;
  let last: number | undefined;
  let request: number | undefined;
  let paused = false;
  let picture: Picture | undefined;

  const begin = (performance: Performance, began: number) => {
    const { from, gesture, moving, turn } = performance;
    const until = moving ? timingOf(gesture).still : from;
    const ageAt = (seconds: number) => Math.min(from + seconds, until);
    const state: AvatarStateDefinition = {
      // A new name makes the library ease into it, even from the same gesture.
      id: `${gesture}-${turn}-${began}`,
      pose: (context) =>
        poses[gesture](context, ageAt(context.stateAge ?? 0), gesture),
    };
    return { ageAt, began, gesture, moving, state, until };
  };

  let doing = begin({ from: 0, gesture: "rest", moving: false, turn: 0 }, 0);
  let mixBefore = everyGesture((gesture) => (gesture === "rest" ? 1 : 0));
  const ages = everyGesture(() => 0);

  const ageNow = () => doing.ageAt((clock - doing.began) / 1000);

  /** Draws the moment of the clock. Says whether the next one would differ. */
  const draw = () => {
    const calm = isCalm();
    const { gesture, state, until } = doing;
    const { gaze, motionBlend, moving, stateAge } = animator.step({
      mood: isHappy(gesture) ? "happy" : "neutral",
      now: clock,
      reducedMotion: calm,
      state,
      target: gesture === "idle" ? target() : null,
    });
    const blend = calm ? 1 : moodProgress(clock - doing.began);
    ages[gesture] = ageNow();
    picture = {
      ages: { ...ages },
      frame: avatarFrame(pingo, {
        depth: DEPTH,
        mood: isHappy(gesture) ? "happy" : "neutral",
        reducedMotion: calm,
        state,
        stateAge,
        time: clock / 1000,
        view: VIEW,
        ...(gaze ? { gaze } : {}),
        ...(motionBlend ? { motionBlend } : {}),
      }),
      mix: everyGesture(
        (name) =>
          mixBefore[name] + (Number(name === gesture) - mixBefore[name]) * blend
      ),
    };
    paint(picture);
    return (
      moving ||
      clock - doing.began < (calm ? 0 : MOOD_MS) ||
      ages[gesture] < until
    );
  };

  const queue = () => {
    if (request === undefined && !paused) {
      request = requestAnimationFrame(tick);
    }
  };
  const tick = (now: number) => {
    request = undefined;
    const interval = isSlow(doing.gesture) ? CALM_FRAME : QUICK_FRAME;
    const passed = last === undefined ? interval : now - last;
    if (passed < interval - SLACK) {
      queue();
      return;
    }
    last = now;
    clock += passed;
    if (draw()) {
      queue();
    } else {
      last = undefined;
    }
  };

  const stop = () => {
    if (request !== undefined) {
      cancelAnimationFrame(request);
    }
    request = undefined;
    last = undefined;
  };

  return {
    /** Nobody sees him. He goes on from the same moment with `resume`. */
    pause: () => {
      paused = true;
      stop();
    },
    perform: (performance: Performance) => {
      const { from, gesture, moving } = performance;
      const isThere =
        !(moving || isCalm()) && gesture === doing.gesture && ageNow() === from;
      if (isThere) {
        return;
      }
      if (picture) {
        // From the mixture on screen, even in the middle of another change.
        mixBefore = picture.mix;
      }
      doing = begin(performance, clock);
      if (isCalm()) {
        stop();
        draw();
        return;
      }
      queue();
    },
    /** The same moment again, because the colors or the size changed. */
    repaint: () => {
      if (picture) {
        paint(picture);
      } else {
        draw();
      }
    },
    resume: () => {
      paused = false;
      queue();
    },
  };
};

export type Actor = ReturnType<typeof makeActor>;
