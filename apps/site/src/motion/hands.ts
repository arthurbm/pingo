import type { Life } from "./life.ts";
import type { Point } from "./path.ts";

/** A finger that moves less than this only pokes. */
const SLACK = 6;
/** On a touch screen, a finger that rests this long picks him up. */
const REST_MILLIS = 190;
/** The speed of a throw is the one of the last moments in the hand. */
const RECENT_MILLIS = 110;

interface Sample extends Point {
  readonly at: number;
}

/**
 * Lets a person poke, carry and throw something. A finger that wants to scroll
 * still scrolls: only sideways, or after resting on him, does it take him.
 */
export const makeHands = (
  life: Life,
  target: HTMLElement,
  {
    onCarry,
    onPick,
    onPoke,
    onThrow,
  }: {
    readonly onCarry: (at: Point, speed: Point) => void;
    /** False when he cannot be taken now. */
    readonly onPick: (at: Point) => boolean;
    readonly onPoke: () => void;
    readonly onThrow: (speed: Point) => void;
  }
) => {
  let id: number | undefined;
  let start: Point = { x: 0, y: 0 };
  let samples: Sample[] = [];
  let isHeld = false;
  let wasHeld = false;
  let endRest: (() => void) | undefined;

  const speed = (now: number): Point => {
    const last = samples.at(-1);
    // A hand that stopped before it opened throws nothing.
    if (!last || now - last.at > RECENT_MILLIS) {
      return { x: 0, y: 0 };
    }
    const first = samples.find(({ at }) => last.at - at < RECENT_MILLIS);
    if (!first || last.at - first.at < 8) {
      return { x: 0, y: 0 };
    }
    const seconds = (last.at - first.at) / 1000;
    return { x: (last.x - first.x) / seconds, y: (last.y - first.y) / seconds };
  };
  const pick = (at: Point) => {
    endRest?.();
    if (id === undefined || isHeld || !onPick(at)) {
      return;
    }
    isHeld = true;
    target.dataset.held = "";
    target.setPointerCapture(id);
  };
  const drop = (now: number | null) => {
    endRest?.();
    id = undefined;
    target.removeAttribute("data-held");
    if (isHeld) {
      isHeld = false;
      wasHeld = true;
      onThrow(now === null ? { x: 0, y: 0 } : speed(now));
    }
  };

  life.on(target, "pointerdown", (event) => {
    if (id !== undefined || event.button !== 0) {
      return;
    }
    id = event.pointerId;
    wasHeld = false;
    start = { x: event.clientX, y: event.clientY };
    samples = [{ ...start, at: event.timeStamp }];
    if (event.pointerType !== "mouse") {
      endRest = life.later(REST_MILLIS, () => pick(start));
    }
  });
  life.on(target, "pointermove", (event) => {
    if (event.pointerId !== id) {
      return;
    }
    const at = { x: event.clientX, y: event.clientY };
    samples.push({ ...at, at: event.timeStamp });
    samples = samples.slice(-12);
    const across = Math.abs(at.x - start.x);
    const far = Math.hypot(across, at.y - start.y);
    const isSideways = across > Math.abs(at.y - start.y);
    if (!isHeld && far > SLACK) {
      if (event.pointerType === "mouse" || isSideways) {
        pick(start);
      } else {
        endRest?.();
      }
    }
    if (isHeld) {
      onCarry(at, speed(event.timeStamp));
    }
  });
  // A finger may leave him before he is taken, and a window may take it away.
  // So the end of a touch is heard wherever it happens.
  const release = (event: PointerEvent) => {
    // What was touched is a part of him, and loses the finger to all of him.
    const isStillHis =
      event.type === "lostpointercapture" &&
      target.hasPointerCapture(event.pointerId);
    if (event.pointerId === id && !isStillHis) {
      drop(event.type === "pointerup" ? event.timeStamp : null);
    }
  };
  life.on(window, "pointerup", release);
  life.on(window, "pointercancel", release);
  life.on(window, "lostpointercapture", release);
  life.on(window, "blur", () => drop(null));
  // Once he is in the hand, the finger no longer scrolls the page.
  life.on(
    target,
    "touchmove",
    (event) => {
      if (isHeld && event.cancelable) {
        event.preventDefault();
      }
    },
    { passive: false }
  );
  life.on(target, "contextmenu", (event) => event.preventDefault());
  life.on(target, "click", () => {
    if (!wasHeld) {
      onPoke();
    }
    wasHeld = false;
  });
  life.onEnd(() => target.removeAttribute("data-held"));
};
