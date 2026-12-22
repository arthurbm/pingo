import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { expect, it } from "vitest";
import { orderToHold, shownNotes } from "../src/grid/shown-notes.ts";
import { makeServer, onPhone, WORK } from "./sync.ts";

const id = (last: number) => `3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0d00${last}`;

it("shows only what is in focus, and nothing of what arrives elsewhere", () => {
  const server = makeServer();
  server.elsewhere(id(1), { body: "ata", collection: WORK });
  server.elsewhere(id(2), { body: "presente" });
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      const work = { collection: WORK };
      const now = (focus: typeof work | null, held: string[] | null = null) => {
        const { arrived, notes } = shownNotes(sync.current(), held, focus);
        return [notes.map(({ body }) => body), arrived];
      };
      expect(now(work)).toEqual([["ata"], 0]);
      expect(now(null)).toEqual([["ata", "presente"], 0]);

      server.elsewhere(id(3), { body: "segredo" }, { tell: true });
      yield* TestClock.adjust(0);
      expect(now(work, [id(1)])).toEqual([["ata"], 0]);
      expect(now(null, [id(1), id(2)])).toEqual([["ata", "presente"], 1]);

      server.elsewhere(
        id(4),
        { body: "pauta", collection: WORK },
        { tell: true }
      );
      yield* TestClock.adjust(0);
      expect(now(work, [id(1)])).toEqual([["ata"], 1]);

      // One that leaves the Collection is gone at once, held or not.
      server.elsewhere(id(1), { collection: null }, { tell: true });
      yield* TestClock.adjust(0);
      expect(now(work, [id(1), id(4)])).toEqual([["pauta"], 0]);
    })
  );
});

it("puts pins first in their order, and leaves archived notes out", () => {
  const server = makeServer();
  for (const [last, labels] of [
    [1, ["Prompt"]],
    [2, []],
    [3, ["prompt", "ideia"]],
    [4, ["prompt"]],
  ] as const) {
    server.elsewhere(id(last), { body: `nota ${last}` });
    server.labelledElsewhere(id(last), labels);
  }
  server.movedElsewhere(id(4), "archived");
  server.pinnedElsewhere([id(3), id(2)]);
  return onPhone(server, (sync) =>
    Effect.sync(() => {
      const now = (
        focus: { label: string } | null,
        held: readonly string[] | null = null
      ) => {
        const { arrived, notes, pinned } = shownNotes(
          sync.current(),
          held,
          focus
        );
        return [pinned, notes]
          .map((list) => list.map((note) => note.id))
          .concat([[`${arrived}`]]);
      };
      expect(now(null)).toEqual([[id(3), id(2)], [id(1)], ["0"]]);
      expect(now({ label: "PROMPT" })).toEqual([[id(3)], [id(1)], ["0"]]);

      // Someone looks. What loses its pin is at its place, and no news.
      const order = orderToHold(sync.current(), null);
      sync.unpin(id(3));
      const [pinned, notes, arrived] = now(null, order);
      expect(pinned).toEqual([id(2)]);
      expect(notes?.toSorted()).toEqual([id(1), id(3)]);
      expect(arrived).toEqual(["0"]);
    })
  );
});
