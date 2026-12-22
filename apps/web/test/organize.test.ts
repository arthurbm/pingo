import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { expect, it } from "vitest";
import type { NoteRecord } from "#notes/note-record";
import type { NoteSync } from "#notes/note-sync";
import { FAMILY, makeServer, onPhone, WORK } from "./sync.ts";

const ID = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a001";
const TWO = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a002";
const THREE = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a003";
/** Longer than any pause before a write leaves, and than one retry. */
const SETTLED = "6 seconds";
const FIRST = { after: null, before: null };

const withNotes = (...ids: readonly string[]) => {
  const server = makeServer();
  for (const id of ids) {
    server.elsewhere(id, { body: `texto ${id.at(-1)}`, collection: WORK });
  }
  return server;
};
const labelsHere = (sync: NoteSync["Service"], id = ID) => sync.get(id)?.labels;
const add = (...names: readonly string[]) => ({ add: names, remove: [] });

it("labels a note that is still being written, once it is on the server", () => {
  const server = makeServer();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      sync.label(ID, add("Prompt"));
      yield* TestClock.adjust(SETTLED);
      // Nothing was written, so there is no note to have it.
      expect(server.labelled).toEqual([]);
      expect(labelsHere(sync)).toEqual(["Prompt"]);

      server.turn("off");
      sync.edit(ID, { body: "ditado" });
      sync.label(ID, add("ideias"));
      sync.label(ID, { add: ["PROMPT"], remove: ["Ideias"] });
      yield* TestClock.adjust(SETTLED);
      expect(labelsHere(sync)).toEqual(["Prompt"]);

      server.turn("on");
      yield* TestClock.adjust("1 minute");
      expect(server.labelled).toMatchObject([{ add: ["Prompt"], remove: [] }]);
      expect(server.saved(ID)).toMatchObject({
        body: "ditado",
        labels: ["Prompt"],
      });
      expect(sync.get(ID)?.state).toEqual({ _tag: "Confirmed" });
    })
  );
});

it("keeps what each device adds, and text typed on the revision before", () => {
  const server = withNotes(ID);
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("off");
      sync.label(ID, add("celular"));
      sync.edit(ID, { body: "do celular" });
      server.labelledElsewhere(ID, ["laptop"]);
      yield* TestClock.adjust(SETTLED);
      expect(labelsHere(sync)).toEqual(["celular", "laptop"]);

      server.turn("on");
      yield* TestClock.adjust("1 minute");
      expect(server.saved(ID)).toMatchObject({
        body: "do celular",
        labels: ["celular", "laptop"],
      });
      expect(server.savedAll()).toHaveLength(1);
    })
  );
});

it("follows a new name and a deletion, also in what still has to be sent", () => {
  const server = withNotes(ID);
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.labelledElsewhere(ID, ["cliente", "prazo"]);
      yield* TestClock.adjust(0);
      server.turn("off");
      sync.label(ID, { add: ["novo"], remove: ["cliente"] });
      const { collections } = sync.current();
      const tell = (labels: object) =>
        server.tell({ _tag: "CollectionsChanged", collections, labels });
      tell({
        all: ["novinho", "prazo"],
        renamed: { from: "novo", to: "novinho" },
      });
      tell({ all: ["novinho"], removed: "prazo" });
      yield* TestClock.adjust(0);

      expect(labelsHere(sync)).toEqual(["novinho"]);
      expect(sync.current().labels).toEqual(["novinho"]);
    })
  );
});

it("says that there is no room for another label, and drops it", () => {
  const server = withNotes(ID);
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("full");
      sync.label(ID, add("mais uma"));
      yield* TestClock.adjust(SETTLED);
      expect(sync.current().labelsFull).toBe(true);
      expect(labelsHere(sync)).toEqual([]);
      expect(sync.get(ID)?.state).toEqual({ _tag: "Confirmed" });
    })
  );
});

it("archives with the last words, and edits there without bringing it back", () => {
  const server = withNotes(ID);
  const kept: NoteRecord[] = [];
  return onPhone(
    server,
    (sync) =>
      Effect.gen(function* () {
        server.turn("off");
        sync.edit(ID, { body: "últimas palavras" });
        sync.archive(ID);
        expect(sync.get(ID)?.archived).toBe(true);
        yield* TestClock.adjust(SETTLED);
        // It waits on the device, as text does.
        expect(kept).toMatchObject([{ id: ID, wanted: "archived" }]);

        server.turn("on");
        yield* TestClock.adjust("1 minute");
        expect(server.saved(ID)).toMatchObject({
          archived: true,
          body: "últimas palavras",
          collection: WORK,
        });
        sync.edit(ID, { body: "e mais" });
        yield* TestClock.adjust(SETTLED);
        expect(server.saved(ID)).toMatchObject({
          archived: true,
          body: "e mais",
        });

        sync.takeBack(ID);
        yield* TestClock.adjust(SETTLED);
        expect(server.saved(ID)).not.toHaveProperty("archived");
        // It never left, so work goes on seeing it.
        expect(server.saved(ID)).toMatchObject({ collection: WORK });
        expect(server.moves).toHaveLength(2);
        expect(kept).toEqual([]);
      }),
    kept
  );
});

it("undoes Trash back into the archive", () => {
  const server = makeServer();
  server.elsewhere(ID, { body: "guardada", collection: FAMILY });
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      sync.archive(ID);
      yield* TestClock.adjust(SETTLED);
      sync.throwAway(ID);
      yield* TestClock.adjust(SETTLED);
      sync.takeBack(ID, { archived: true, collection: FAMILY });
      yield* TestClock.adjust(SETTLED);
      expect(server.saved(ID)).toMatchObject({
        archived: true,
        collection: FAMILY,
      });
      expect(server.saved(ID)?.eraseAt).toBeUndefined();
    })
  );
});

it("moves pins at once, and ends in the order of the server", () => {
  const server = withNotes(ID, TWO, THREE);
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      sync.pin(ID, FIRST);
      sync.pin(TWO, FIRST);
      expect(sync.current().pins).toEqual([TWO, ID]);
      yield* TestClock.adjust(SETTLED);
      expect(server.pins()).toEqual([TWO, ID]);

      // Another device puts a third on top while this one swaps the two.
      server.turn("slow");
      sync.pin(ID, { after: null, before: TWO });
      server.pinnedElsewhere([THREE, TWO, ID]);
      yield* TestClock.adjust(0);
      expect(sync.current().pins).toEqual([ID, THREE, TWO]);
      yield* TestClock.adjust("1 minute");
      expect(sync.current().pins).toEqual(server.pins());
      expect(sync.current().pins).toHaveLength(3);
    })
  );
});

it("takes the pin of an archived note, and gives it back with an undo", () => {
  const server = withNotes(ID, TWO);
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      sync.pin(ID, FIRST);
      sync.pin(TWO, FIRST);
      yield* TestClock.adjust(SETTLED);
      sync.archive(ID);
      expect(sync.current().pins).toEqual([TWO]);
      yield* TestClock.adjust(SETTLED);
      expect(server.pins()).toEqual([TWO]);

      sync.takeBack(ID);
      sync.pin(ID, { after: TWO, before: null });
      expect(sync.current().pins).toEqual([TWO, ID]);
      yield* TestClock.adjust(SETTLED);
      expect(server.pins()).toEqual([TWO, ID]);
      expect(sync.current().pins).toEqual([TWO, ID]);
    })
  );
});
