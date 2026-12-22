import { Effect, Exit } from "effect";
import { TestClock } from "effect/testing";
import { expect, it } from "vitest";
import type { NoteSync } from "#notes/note-sync";
import { FAMILY, makeServer, onPhone, WORK } from "./sync.ts";

const ID = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a001";
/** Longer than any pause before a write leaves, and than one retry. */
const SETTLED = "6 seconds";

const withNote = (collection: string | null = null) => {
  const server = makeServer();
  server.elsewhere(ID, { body: "do começo", collection });
  return server;
};
/** Where the person finds the note. */
const place = (sync: NoteSync["Service"]) => {
  const { notes, trash } = sync.current();
  return [notes.has(ID) && "notes", trash.has(ID) && "trash"].filter(Boolean);
};

it("takes a note away at once, and to Trash when there is a connection", () => {
  const server = withNote();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("off");
      sync.throwAway(ID);
      expect(place(sync)).toEqual(["trash"]);
      expect(sync.get(ID)?.eraseAt).toBeNull();
      yield* TestClock.adjust(SETTLED);

      server.turn("on");
      yield* TestClock.adjust("1 minute");
      expect(sync.get(ID)?.eraseAt).toBe(server.saved(ID)?.eraseAt);
      expect(server.saved(ID)?.eraseAt).toBeGreaterThan(0);
    })
  );
});

it("takes the last words along, and never by a place that work sees", () => {
  const server = withNote();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      sync.edit(ID, { body: "últimas palavras", collection: WORK });
      sync.throwAway(ID);
      yield* TestClock.adjust(SETTLED);

      expect(server.heard).toMatchObject([{ body: "últimas palavras" }]);
      expect(server.heard[0]).not.toHaveProperty("collection");
      expect(server.saved(ID)).toMatchObject({
        body: "últimas palavras",
        eraseAt: expect.any(Number),
      });
      expect(server.savedAll()).toHaveLength(1);
    })
  );
});

it("hides a write to work that is under way when its note is thrown away", () => {
  const server = withNote();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("off");
      sync.edit(ID, { collection: WORK });
      // It tried to leave, so its hold would be over at the next attempt.
      yield* TestClock.adjust("10 seconds");
      sync.throwAway(ID);
      server.turn("on");
      yield* TestClock.adjust("1 minute");

      expect(server.heard.at(-1)?.hold).toBe(5000);
      expect(server.saved(ID)).toMatchObject({ collection: null });
      expect(place(sync)).toEqual(["trash"]);
    })
  );
});

it("takes both versions of a conflict that is thrown away", () => {
  const server = withNote();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.elsewhere(ID, { body: "do laptop" });
      sync.edit(ID, { body: "do celular" });
      sync.throwAway(ID);
      yield* TestClock.adjust(SETTLED);

      expect(sync.current().notes.size).toBe(0);
      expect(
        [...sync.current().trash.values()].map(({ body }) => body).toSorted()
      ).toEqual(["do celular", "do laptop"]);
      expect(server.savedAll().every(({ eraseAt }) => eraseAt)).toBe(true);
    })
  );
});

it("undoes with nothing to send while the last words are still leaving", () => {
  const server = withNote(WORK);
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("slow");
      sync.edit(ID, { body: "últimas palavras" });
      yield* TestClock.adjust("2 seconds");
      sync.throwAway(ID);
      sync.takeBack(ID, { collection: WORK });
      expect(place(sync)).toEqual(["notes"]);
      yield* TestClock.adjust(SETTLED);

      expect(server.moves).toEqual([]);
      expect(server.saved(ID)).toMatchObject({
        body: "últimas palavras",
        collection: WORK,
      });
      expect(sync.get(ID)?.state).toEqual({ _tag: "Confirmed" });
    })
  );
});

it("undoes back to a private Collection, but never to a shared one", () => {
  const server = withNote(FAMILY);
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      sync.throwAway(ID);
      yield* TestClock.adjust(SETTLED);
      sync.takeBack(ID, { collection: FAMILY });
      expect(place(sync)).toEqual(["notes"]);
      yield* TestClock.adjust(SETTLED);
      expect(server.saved(ID)).toMatchObject({ collection: FAMILY });
      expect(server.saved(ID)?.eraseAt).toBeUndefined();

      sync.edit(ID, { collection: WORK });
      yield* TestClock.adjust(SETTLED);
      sync.throwAway(ID);
      yield* TestClock.adjust(SETTLED);
      sync.takeBack(ID, { collection: WORK });
      yield* TestClock.adjust(SETTLED);
      expect(server.saved(ID)).toMatchObject({ collection: null });
      expect(sync.get(ID)).toMatchObject({
        collection: null,
        state: { _tag: "Confirmed" },
      });
    })
  );
});

it("undoes a move to Trash whose answer was lost", () => {
  const server = withNote();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("deaf");
      sync.throwAway(ID);
      yield* TestClock.adjust("2 seconds");
      sync.takeBack(ID);
      server.turn("on");
      yield* TestClock.adjust("1 minute");

      expect(server.moves.at(-1)?.state).toBe("active");
      expect(server.saved(ID)?.eraseAt).toBeUndefined();
      expect(place(sync)).toEqual(["notes"]);
    })
  );
});

it("has nothing to undo once the note was erased", () => {
  const server = withNote();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      sync.throwAway(ID);
      yield* TestClock.adjust(SETTLED);
      server.turn("off");
      sync.takeBack(ID);
      yield* TestClock.adjust(SETTLED);
      server.erasedElsewhere(ID);
      server.turn("on");
      yield* TestClock.adjust("1 minute");

      expect(server.savedAll()).toEqual([]);
      expect(place(sync)).toEqual([]);
    })
  );
});

it("erases for good what is in Trash, unless it came back meanwhile", () => {
  const server = withNote();
  const other = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a002";
  server.elsewhere(other, { body: "volta" });
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      sync.throwAway(ID);
      sync.throwAway(other);
      yield* TestClock.adjust(SETTLED);
      server.movedElsewhere(other, "active");

      server.turn("off");
      expect((yield* Effect.exit(sync.erase([ID, other])))._tag).toBe(
        "Failure"
      );
      expect(sync.current().trash.size).toBe(2);
      server.turn("on");
      expect(yield* Effect.exit(sync.erase([ID, other]))).toEqual(Exit.void);

      expect(server.savedAll()).toMatchObject([{ body: "volta", id: other }]);
      expect(place(sync)).toEqual([]);
    })
  );
});

it("leaves alone a note whose text is too long to go along", () => {
  const server = withNote();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      sync.edit(ID, { body: "x".repeat(600_000) });
      sync.throwAway(ID);
      yield* TestClock.adjust(SETTLED);

      expect(place(sync)).toEqual(["notes"]);
      expect(sync.get(ID)?.state).toEqual({
        _tag: "Refused",
        reason: "TooLong",
      });
      expect(server.saved(ID)?.eraseAt).toBeUndefined();
    })
  );
});
