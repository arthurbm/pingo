import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { expect, it, vi } from "vitest";
import { shownNotes } from "#grid/shown-notes";
import { afterBurst } from "#moves/burst";
import { Moves } from "#moves/moves";
import type { Drawn } from "#moves/plan-moves";
import { planMoves } from "#moves/plan-moves";
import type { NoteSync } from "#notes/note-sync";
import { atWork, makeServer, onPhone, WORK } from "./sync.ts";

const ID = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a001";
const OTHER = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a002";
const still = { leaves: [], moves: [] };

/** What a grid of one column would animate, from the notes that are here. */
const watch = (sync: NoteSync["Service"]) => {
  const moves = new Moves();
  const draw = (): Drawn => {
    const book = sync.current();
    const shown = shownNotes(book, null, null);
    moves.show({ book, focus: null, room: null, shown });
    const { scene } = moves;
    if (!scene) {
      throw new Error("It shows nothing");
    }
    const places = scene.order.map(
      (id, index) =>
        [id, { height: 100, width: 300, x: 0, y: index * 100 }] as const
    );
    return { ...scene, places: new Map(places) };
  };
  let before = draw();
  return () => {
    const after = draw();
    const plan = planMoves(before, after, { bottom: 600, top: 0 });
    before = after;
    return { knows: after.knows, plan };
  };
};

const two = (sees?: readonly string[]) => {
  const server = makeServer(sees ? { sees } : {});
  server.elsewhere(ID, { body: "uma", collection: WORK });
  server.elsewhere(OTHER, { body: "outra", collection: WORK });
  return server;
};

it("leaves nothing to animate of a note that left work, nor a picture of it", () => {
  const server = two([WORK]);
  return atWork(server, (sync) =>
    Effect.gen(function* () {
      const next = watch(sync);
      // Archived here, it is still within reach, so a picture of it may fade.
      sync.archive(ID);
      yield* TestClock.adjust("1 second");
      const archived = next();
      expect(archived.plan.leaves).toEqual([{ id: ID, toward: 0 }]);

      // The phone takes both away from work.
      server.elsewhere(ID, { collection: null }, { tell: true });
      server.elsewhere(OTHER, { collection: null }, { tell: true });
      yield* TestClock.adjust("1 second");
      const gone = next();
      expect(gone.plan).toEqual(still);
      expect([gone.knows(ID), gone.knows(OTHER)]).toEqual([false, false]);
    })
  );
});

it("shows a note thrown away at work go at once, and lets it fade at home", async () => {
  const leaves = (sync: NoteSync["Service"]) =>
    Effect.gen(function* () {
      const next = watch(sync);
      sync.throwAway(ID);
      yield* TestClock.adjust(0);
      return next().plan.leaves;
    });
  const seen: unknown[] = [];
  const keep = (sync: NoteSync["Service"]) =>
    Effect.map(leaves(sync), (plan) => {
      seen.push(plan);
    });
  await atWork(two([WORK]), keep);
  await onPhone(two(), keep);
  expect(seen).toEqual([[], [{ id: ID, toward: 0 }]]);
});

it("reacts once to many notes put away in a row, when the last one is gone", () => {
  vi.useFakeTimers();
  const seen: number[] = [];
  const react = afterBurst<string>(() => seen.push(performance.now()));
  const start = performance.now();
  for (let count = 0; count < 10; count += 1) {
    react("glance");
    vi.advanceTimersByTime(250);
  }
  expect(seen).toEqual([]);
  vi.advanceTimersByTime(1000);
  // Another one soon after belongs to the same burst.
  react("glance");
  vi.advanceTimersByTime(3000);
  expect(seen.map((time) => time - start)).toEqual([9 * 250 + 320]);

  react("glance");
  vi.advanceTimersByTime(1000);
  expect(seen).toHaveLength(2);
  vi.useRealTimers();
});
