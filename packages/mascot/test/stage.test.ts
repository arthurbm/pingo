import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Performance } from "../src/stage.ts";
import { makeStage } from "../src/stage.ts";

const SECOND = 1000;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/** A page with Pingo in several places, and what each one shows. */
const page = ({ calm = false } = {}) => {
  let hidden = false;
  const stage = makeStage({
    front: "toast",
    isCalm: () => calm,
    isHidden: () => hidden,
    writer: "header",
  });
  const shown = new Map<string, Performance>();
  const enter = (
    part: string,
    wants: Partial<Parameters<typeof stage.enter>[1]> = {}
  ) => {
    const face = stage.enter(part, {
      covered: () => false,
      holds: null,
      idles: "never",
      onScreen: true,
      ...wants,
    });
    stage.watch(part, (performance) => shown.set(part, performance));
    return face;
  };
  return {
    enter,
    hide: (now: boolean) => {
      hidden = now;
      stage.refresh();
    },
    /** The places that move now. */
    moving: () =>
      [...shown].filter(([, { moving }]) => moving).map(([part]) => part),
    shows: (part: string) => shown.get(part)?.gesture,
    stage,
  };
};

it("moves one Pingo at a time, the wink first and idling last", () => {
  const { enter, moving, shows, stage } = page();
  enter("scene", { idles: "first" });
  enter("header", { idles: "spare" });
  enter("toast");
  expect(moving()).toEqual(["scene"]);

  stage.play("header", "saved");
  expect(moving()).toEqual(["header"]);
  expect(shows("scene")).toBe("rest");

  stage.play("toast", "copied");
  expect(moving()).toEqual(["toast"]);
  // What lost its moment does not come back late.
  vi.advanceTimersByTime(1.5 * SECOND);
  expect(moving()).toEqual(["scene"]);
  expect(shows("header")).toBe("rest");
});

it("idles in the header only when the scene has no room", () => {
  const { enter, moving } = page();
  const scene = enter("scene", { idles: "first" });
  enter("header", { idles: "spare" });

  scene.change({ onScreen: false });
  expect(moving()).toEqual(["header"]);

  scene.change({ onScreen: true });
  expect(moving()).toEqual(["scene"]);
});

it("starts the nod with the dip, and is at rest again after it", () => {
  const { enter, shows, stage } = page();
  enter("header");
  const seen: Performance[] = [];
  stage.watch("header", (performance) => seen.push(performance));

  stage.play("header", "saved");
  expect(seen.at(-1)).toMatchObject({ from: 0.12, gesture: "saved" });

  vi.advanceTimersByTime(1.6 * SECOND);
  expect(shows("header")).toBe("rest");
});

it("falls asleep after 22 seconds alone, and a touch wakes him", () => {
  const { enter, shows, stage } = page();
  enter("scene", { idles: "first" });

  vi.advanceTimersByTime(15 * SECOND);
  stage.touched();
  vi.advanceTimersByTime(21.9 * SECOND);
  expect(shows("scene")).toBe("idle");
  vi.advanceTimersByTime(0.1 * SECOND);
  expect(shows("scene")).toBe("nap");

  vi.advanceTimersByTime(60 * SECOND);
  expect(shows("scene")).toBe("nap");
  stage.touched();
  expect(shows("scene")).toBe("idle");
});

it("writes once when the text starts, and typing stops everything else", () => {
  const { enter, moving, shows, stage } = page();
  enter("scene", { idles: "first" });
  enter("header");
  stage.play("scene", "flight");
  expect(shows("scene")).toBe("flight");

  stage.typed({ blank: false });
  expect(moving()).toEqual(["header"]);
  expect(shows("header")).toBe("writing");
  expect(shows("scene")).toBe("rest");
  const first = vi.getTimerCount();

  vi.advanceTimersByTime(1 * SECOND);
  stage.typed({ blank: false });
  expect(vi.getTimerCount()).toBe(first);
  vi.advanceTimersByTime(1.55 * SECOND);
  // The sweep is over, and he keeps the pencil while there is text.
  stage.typed({ blank: false });
  expect(shows("header")).toBe("writing");
  expect(moving()).not.toContain("header");
});

it("puts the pencil down for another note, or once the text is gone", () => {
  const { enter, moving, shows, stage } = page();
  enter("header");
  stage.typed({ blank: false });
  stage.opened();
  expect(shows("header")).toBe("rest");

  stage.typed({ blank: false });
  expect(moving()).toEqual(["header"]);
  stage.typed({ blank: true });
  expect(shows("header")).toBe("rest");
});

it("never nods while someone types, and nods for the note just left", () => {
  const { enter, shows, stage } = page();
  enter("header");
  stage.typed({ blank: false });
  stage.play("header", "saved");
  expect(shows("header")).toBe("writing");

  stage.opened();
  stage.play("header", "saved");
  expect(shows("header")).toBe("saved");
  stage.typed({ blank: false });
  expect(shows("header")).toBe("writing");
});

it("reacts to the network once, after a pause in typing, and then holds", () => {
  const { enter, moving, shows, stage } = page();
  const header = enter("header");
  stage.typed({ blank: false });
  vi.advanceTimersByTime(0.4 * SECOND);
  stage.typed({ blank: false });

  header.change({ holds: "waiting" });
  vi.advanceTimersByTime(0.9 * SECOND);
  expect(shows("header")).toBe("writing");
  vi.advanceTimersByTime(0.1 * SECOND);
  expect(shows("header")).toBe("waiting");
  expect(moving()).toEqual(["header"]);

  vi.advanceTimersByTime(2.7 * SECOND);
  expect(moving()).toEqual([]);
  expect(shows("header")).toBe("waiting");

  // Neither more text nor another editor makes him sigh again.
  stage.typed({ blank: false });
  vi.advanceTimersByTime(5 * SECOND);
  header.change({ holds: null });
  header.change({ holds: "waiting" });
  vi.advanceTimersByTime(5 * SECOND);
  expect(shows("header")).toBe("waiting");
  expect(moving()).toEqual([]);

  header.change({ holds: null });
  expect(shows("header")).toBe("writing");
});

it("stands still in the middle of a reaction when the person types", () => {
  const { enter, moving, shows, stage } = page();
  const header = enter("header");
  stage.typed({ blank: false });
  vi.advanceTimersByTime(4 * SECOND);
  header.change({ holds: "waiting" });
  vi.advanceTimersByTime(1 * SECOND);
  expect(moving()).toEqual(["header"]);

  stage.typed({ blank: false });

  expect(moving()).toEqual([]);
  expect(shows("header")).toBe("waiting");
});

it("stops behind a sheet and in a hidden window, but not inside the sheet", () => {
  let covered = false;
  const { enter, hide, moving, stage } = page();
  enter("scene", { covered: () => covered, idles: "first" });
  enter("search", { holds: "look" });
  // The one that waits is also an answer to what the person did.
  expect(moving()).toEqual(["search"]);
  vi.advanceTimersByTime(2.7 * SECOND);
  expect(moving()).toEqual(["scene"]);

  covered = true;
  stage.refresh();
  expect(moving()).toEqual([]);
  covered = false;
  stage.refresh();
  expect(moving()).toEqual(["scene"]);

  hide(true);
  expect(moving()).toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
  hide(false);
  expect(moving()).toEqual(["scene"]);
});

it("takes off after the nod if the plane was tapped during it", () => {
  const { enter, moving, shows, stage } = page();
  enter("scene", { idles: "first" });
  enter("header");
  stage.play("header", "saved");

  stage.play("scene", "flight");
  expect(shows("scene")).toBe("rest");
  vi.advanceTimersByTime(1.6 * SECOND);
  expect(shows("scene")).toBe("flight");

  // Another tap in the air is another flight, and not a longer one.
  vi.advanceTimersByTime(1 * SECOND);
  stage.play("scene", "flight");
  vi.advanceTimersByTime(2 * SECOND);
  expect(moving()).toEqual(["scene"]);
  expect(shows("scene")).toBe("flight");
  vi.advanceTimersByTime(0.1 * SECOND);
  expect(shows("scene")).toBe("idle");
});

it("only changes the pose with reduced motion", () => {
  const { enter, moving, shows, stage } = page({ calm: true });
  enter("scene", { idles: "first" });
  enter("toast");
  const header = enter("header", { holds: "waiting" });
  expect(shows("scene")).toBe("rest");
  expect(shows("header")).toBe("waiting");

  stage.play("toast", "copied");
  expect(shows("toast")).toBe("copied");
  stage.play("scene", "flight");
  vi.advanceTimersByTime(30 * SECOND);
  expect(shows("scene")).toBe("rest");
  header.change({ holds: null });
  stage.typed({ blank: false });
  expect(shows("header")).toBe("writing");
  expect(moving()).toEqual([]);
});
