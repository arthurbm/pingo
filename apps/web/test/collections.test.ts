import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { expect, it } from "vitest";
import { countIn } from "#collections/remove-collection";
import { destinationsFrom } from "#notes/destination";
import { collections, FAMILY, makeServer, onPhone, WORK } from "./sync.ts";

const ID = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0c001";
const OTHER = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0c002";
/** Longer than any pause before a write leaves, and than one retry. */
const SETTLED = "6 seconds";

it("puts the notes of a deleted collection in the Inbox, with their text", () => {
  const server = makeServer();
  server.elsewhere(ID, { body: "guardada", collection: WORK });
  server.elsewhere(OTHER, { body: "da família", collection: FAMILY });
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      sync.edit(ID, { body: "guardada, e mais" });
      server.removedElsewhere(WORK);
      yield* TestClock.adjust(0);

      expect(sync.current().collections).toEqual(collections.slice(1));
      expect(sync.get(ID)).toMatchObject({
        body: "guardada, e mais",
        collection: null,
      });
      expect(sync.get(OTHER)).toMatchObject({ collection: FAMILY });

      yield* TestClock.adjust(SETTLED);
      expect(server.savedAll()).toHaveLength(2);
      expect(server.saved(ID)).toMatchObject({
        body: "guardada, e mais",
        collection: null,
      });
    })
  );
});

it("sends a Pending Capture aimed at a deleted collection to the Inbox", () => {
  const server = makeServer();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("off");
      sync.edit(ID, { body: "no túnel", collection: WORK });
      sync.edit(OTHER, { body: "ainda não saiu" });
      yield* TestClock.adjust(SETTLED);
      sync.edit(OTHER, { collection: WORK });
      // One is on its way without an answer, and the other waits.
      server.removedElsewhere(WORK);
      yield* TestClock.adjust(0);
      expect(sync.get(OTHER)).toMatchObject({ collection: null, held: null });

      server.turn("on");
      yield* TestClock.adjust("1 minute");
      for (const id of [ID, OTHER]) {
        expect(server.saved(id)).toMatchObject({ collection: null });
        expect(sync.get(id)).toMatchObject({
          collection: null,
          state: { _tag: "Confirmed" },
        });
      }
    })
  );
});

it("counts the archived notes of a collection too, and no other", () => {
  const server = makeServer();
  server.elsewhere(ID, { body: "à vista", collection: WORK });
  server.elsewhere(OTHER, { body: "arquivada", collection: WORK });
  server.movedElsewhere(OTHER, "archived");
  return onPhone(server, (sync) =>
    Effect.sync(() => {
      expect(countIn(sync.current(), WORK)).toBe(2);
      expect(countIn(sync.current(), FAMILY)).toBe(0);
    })
  );
});

it("says which work browser sees a collection, in a line however many there are", () => {
  const [work] = collections;
  const wordsFor = (...names: readonly string[]) =>
    destinationsFrom([
      {
        ...work,
        seenBy: names.map((name) => ({ name, system: "Windows" })),
      } as (typeof collections)[number],
    ]).at(-1)?.visibility;
  expect(wordsFor("Chrome")).toBe("Visible at work: Chrome on Windows");
  expect(wordsFor("Edge", "Chrome", "Firefox")).toBe(
    "Visible at work: Edge on Windows and 2 more"
  );
  // From a server that does not say it yet.
  expect(wordsFor()).toBe("Visible at work");
});
