import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Gesture } from "../src/gestures.ts";
import { gestureNames, gestures } from "../src/gestures.ts";
import type { Picture } from "../src/live/actor.ts";
import { makeActor } from "../src/live/actor.ts";

const FRAME = 1000 / 60;

beforeEach(() => {
  Object.assign(globalThis, {
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    requestAnimationFrame: (draw: (now: number) => void) =>
      setTimeout(() => draw(performance.now()), FRAME),
  });
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const act = ({ calm = false } = {}) => {
  const pictures: Picture[] = [];
  const actor = makeActor({
    isCalm: () => calm,
    paint: (picture) => pictures.push(picture),
    target: () => null,
  });
  let turn = 0;
  return {
    actor,
    drawnIn: (seconds: number) => {
      const before = pictures.length;
      vi.advanceTimersByTime(seconds * 1000);
      return pictures.length - before;
    },
    last: () => pictures.at(-1) as Picture,
    perform: (gesture: Gesture, moving = true, from = 0) => {
      turn += 1;
      actor.perform({ from, gesture, moving, turn });
    },
    pictures,
  };
};

/** How far apart two pictures of the body are, in the units of the drawing. */
const distance = (a: Picture, b: Picture) =>
  Math.max(
    ...a.frame.root.map((n, i) => Math.abs(n - (b.frame.root[i] ?? 0))),
    ...a.frame.surface.eyes.flatMap(({ dx, dy }, i) => [
      Math.abs(dx - (b.frame.surface.eyes[i]?.dx ?? 0)),
      Math.abs(dy - (b.frame.surface.eyes[i]?.dy ?? 0)),
    ])
  );

const held = gestureNames.filter((name) =>
  Number.isFinite(gestures[name].still)
);

it.each(held)("asks for no frame once %s is still", (gesture) => {
  const { drawnIn, perform } = act();
  perform(gesture);
  drawnIn(gestures[gesture].still + 0.5);

  expect(drawnIn(60)).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});

it("draws idling at 30 frames a second", () => {
  const { drawnIn, perform } = act();
  perform("idle");
  drawnIn(1);
  expect(drawnIn(10)).toBeGreaterThan(280);
  expect(drawnIn(10)).toBeLessThan(320);
});

it("ends the nap at rest between two breaths, with no jump", () => {
  const { drawnIn, last, perform, pictures } = act();
  perform("nap");
  drawnIn(11.5);
  const before = pictures.length - 1;
  drawnIn(2);
  const ending = pictures.slice(before);
  for (const [index, picture] of ending.slice(1).entries()) {
    expect(distance(ending[index] as Picture, picture)).toBeLessThan(0.2);
  }
  // The eyes stay shut and the last Z is gone.
  expect(last().ages.nap).toBe(12.6);
  expect(pictures.length).toBeLessThan(12.7 * 32);
});

const interrupted = held.flatMap((from) =>
  [0.3, 0.7].map((at) => [from, at] as const)
);

it.each(interrupted)(
  "leaves %s at %d of the way from where he is",
  (from, at) => {
    const { drawnIn, last, perform } = act();
    perform("idle");
    drawnIn(1);
    perform(from);
    drawnIn(Math.max(gestures[from].still * at, 0.1));
    const step = FRAME / 1000;
    drawnIn(step);
    const before = last();

    perform("writing");
    drawnIn(step * 2);

    expect(distance(before, last())).toBeLessThan(1.2);
  }
);

it("goes to the still pose when he loses the turn halfway", () => {
  const { drawnIn, last, perform } = act();
  perform("blocked");
  drawnIn(0.3);
  perform("blocked", false, gestures.blocked.still);
  drawnIn(1);
  const stopped = last();
  expect(drawnIn(10)).toBe(0);

  const whole = act();
  whole.perform("blocked");
  whole.drawnIn(2);
  expect(distance(stopped, whole.last())).toBeLessThan(0.05);
});

it("paints again without moving when the colors change", () => {
  const { actor, drawnIn, last, perform, pictures } = act();
  perform("waiting");
  drawnIn(5);
  const before = last();
  actor.repaint();
  expect(last()).toEqual(before);
  expect(pictures.length).toBeGreaterThan(1);
  expect(drawnIn(5)).toBe(0);
});

it("draws one picture for each pose with reduced motion", () => {
  const { drawnIn, last, perform, pictures } = act({ calm: true });
  perform("copied", false, gestures.copied.calm);
  expect(drawnIn(5)).toBeLessThanOrEqual(1);
  expect(pictures.length).toBe(1);
  expect(last().ages.copied).toBe(gestures.copied.calm);
  expect(last().mix.copied).toBe(1);
});

it("stops where he is when nobody can see him, and goes on from there", () => {
  const { actor, drawnIn, last, perform } = act();
  perform("nap");
  drawnIn(3);
  const before = last();
  actor.pause();
  expect(drawnIn(30)).toBe(0);
  actor.resume();
  drawnIn(0.05);
  expect(distance(before, last())).toBeLessThan(0.5);
});

it("glances down to the side and is back at rest", () => {
  const { drawnIn, last, perform } = act();
  perform("copied");
  drawnIn(2);
  perform("rest", false);
  drawnIn(1);
  const rest = last();
  perform("glance");
  drawnIn(0.5);
  const { eyes } = last().frame.surface;
  const before = rest.frame.surface.eyes;
  expect(eyes[0]?.dx).toBeGreaterThan((before[0]?.dx ?? 0) + 1);
  expect(eyes[0]?.dy).toBeGreaterThan((before[0]?.dy ?? 0) + 1);

  drawnIn(2);
  expect(distance(last(), rest)).toBeLessThan(0.05);
});
