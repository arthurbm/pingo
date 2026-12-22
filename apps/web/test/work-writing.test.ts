import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { expect, it, vi } from "vitest";
import type { NoteSync } from "#notes/note-sync";
import type { SignIn } from "#this-browser";
import { atWork, FAMILY, makeServer, WORK } from "./sync.ts";

/** Writing in a **Restricted Session**, which keeps nothing on the computer. */

const ID = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a001";
const NEW = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a002";
/** Longer than any pause before a write leaves, and than one retry. */
const SETTLED = "6 seconds";

const withNote = (sees: readonly string[] = [WORK]) => {
  const server = makeServer({ sees });
  server.elsewhere(ID, { body: "do começo", collection: WORK });
  return server;
};
const bodies = (server: ReturnType<typeof makeServer>) =>
  server
    .savedAll()
    .map(({ body }) => body)
    .toSorted();
/** Whether closing the page now asks first. */
const warns = () =>
  !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
const isHere = (sync: NoteSync["Service"], id = ID) =>
  sync.current().notes.has(id);

it("puts a new note in the only collection there is, with nothing to undo", () => {
  const server = withNote();
  return atWork(server, (sync) =>
    Effect.gen(function* () {
      sync.start(NEW);
      expect(sync.get(NEW)).toMatchObject({ collection: WORK, draft: true });
      sync.edit(NEW, { body: "nova" });
      yield* TestClock.adjust(SETTLED);

      expect(server.saved(NEW)).toMatchObject({
        body: "nova",
        collection: WORK,
      });
      expect(sync.get(NEW)?.held).toBeNull();
    })
  );
});

it("sends nothing until a new note has one of several collections", () => {
  const server = withNote([WORK, FAMILY]);
  return atWork(server, (sync) =>
    Effect.gen(function* () {
      sync.start(NEW);
      sync.edit(NEW, { body: "para onde?" });
      sync.flush();
      // A connection that starts over knows nothing of it, and it stays.
      server.tell(server.snapshot());
      yield* TestClock.adjust("1 minute");
      expect(server.heard).toEqual([]);
      expect(sync.get(NEW)).toMatchObject({
        body: "para onde?",
        collection: null,
        state: { _tag: "LocalOnly" },
      });
      expect(warns()).toBe(true);

      sync.edit(NEW, { collection: FAMILY });
      yield* TestClock.adjust(SETTLED);
      expect(server.saved(NEW)).toMatchObject({
        body: "para onde?",
        collection: FAMILY,
      });
      expect(sync.get(NEW)?.held).toBeNull();
      expect(warns()).toBe(false);

      // From one to another there is something to undo.
      sync.edit(NEW, { collection: WORK });
      expect(sync.get(NEW)?.held).toMatchObject({ back: FAMILY });
    })
  );
});

it("goes on in the newer version after a conflict, and keeps the rest aside", () => {
  const server = withNote();
  return atWork(server, (sync) =>
    Effect.gen(function* () {
      server.elsewhere(ID, { body: "do celular" });
      server.turn("slow");
      sync.edit(ID, { body: "do trabalho" });
      yield* TestClock.adjust("2 seconds");
      sync.edit(ID, { body: "do trabalho, e mais" });
      yield* TestClock.adjust("5 seconds");

      // What came after the write left is on its way to be kept as well.
      expect(sync.get(ID)).toMatchObject({
        body: "do celular",
        preserved: true,
      });
      expect(warns()).toBe(true);
      sync.edit(ID, { body: "do celular, com o meu" });
      server.turn("on");
      yield* TestClock.adjust("1 minute");

      expect(bodies(server)).toEqual([
        "do celular, com o meu",
        "do trabalho",
        "do trabalho, e mais",
      ]);
      expect(sync.current().notes.size).toBe(1);
      expect(sync.get(ID)?.state).toEqual({ _tag: "Confirmed" });
      sync.tell(ID);
      expect(sync.get(ID)?.preserved).toBe(false);
      expect(warns()).toBe(false);
    })
  );
});

it("says nothing of a copy when both wrote the same", () => {
  const server = withNote();
  return atWork(server, (sync) =>
    Effect.gen(function* () {
      server.elsewhere(ID, { body: "igual" });
      sync.edit(ID, { body: "igual" });
      yield* TestClock.adjust(SETTLED);
      expect(sync.get(ID)).toMatchObject({ body: "igual", preserved: false });
      expect(server.savedAll()).toHaveLength(1);
    })
  );
});

it("keeps only unsent text when a note moves out of its reach", () => {
  const server = withNote();
  return atWork(server, (sync) =>
    Effect.gen(function* () {
      server.turn("slow");
      sync.edit(ID, { body: "aceito" });
      yield* TestClock.adjust("2 seconds");
      // The answer to that comes after the news, and does not bring it back.
      server.elsewhere(ID, { collection: null }, { tell: true });
      yield* TestClock.adjust("20 seconds");
      expect(isHere(sync)).toBe(false);

      server.elsewhere(ID, { collection: WORK }, { tell: true });
      yield* TestClock.adjust(0);
      server.turn("off");
      sync.edit(ID, { body: "só aqui" });
      yield* TestClock.adjust(SETTLED);
      server.elsewhere(ID, { collection: null }, { tell: true });
      server.turn("on");
      yield* TestClock.adjust("1 minute");
      expect(sync.get(ID)).toMatchObject({
        body: "só aqui",
        state: { _tag: "Refused", reason: "NotFound" },
      });
      expect(server.saved(ID)?.body).toBe("aceito");
      expect(server.savedAll()).toHaveLength(1);
      expect(warns()).toBe(true);

      sync.discard(ID);
      expect(isHere(sync)).toBe(false);
      expect(warns()).toBe(false);
    })
  );
});

it("waits to throw a note away while the person can undo it", () => {
  const server = withNote();
  return atWork(server, (sync) =>
    Effect.gen(function* () {
      sync.edit(ID, { body: "últimas palavras" });
      sync.throwAway(ID);
      expect(isHere(sync)).toBe(false);
      expect(sync.current().trash.size).toBe(0);
      yield* TestClock.adjust("1 minute");
      expect(server.moves).toEqual([]);
      expect(sync.takeBack(ID, { collection: WORK })).toBe(WORK);
      expect(sync.get(ID)).toMatchObject({ body: "últimas palavras" });

      sync.throwAway(ID);
      sync.letGo(ID);
      yield* TestClock.adjust(SETTLED);
      expect(server.saved(ID)?.eraseAt).toBeGreaterThan(0);
      // Only a personal browser takes it out of there.
      expect(sync.takeBack(ID, { collection: WORK })).toBeUndefined();
      yield* TestClock.adjust(SETTLED);
      expect(server.moves).toHaveLength(1);
      expect(isHere(sync)).toBe(false);
    })
  );
});

it("throws a note away when the person leaves before the time to undo ends", () => {
  const server = withNote();
  server.elsewhere(NEW, { body: "outra", collection: WORK });
  return atWork(server, (sync) =>
    Effect.gen(function* () {
      sync.throwAway(NEW);
      yield* sync.finishThrowing;
      expect(server.saved(NEW)?.eraseAt).toBeGreaterThan(0);
      sync.throwAway(ID);
      expect(warns()).toBe(false);
      yield* TestClock.adjust(0);
      expect(server.saved(ID)?.eraseAt).toBeGreaterThan(0);
    })
  );
});

it("leaves only unsent text when its time ends during a write", () => {
  const server = withNote();
  const reload = vi.fn();
  Object.assign(location, { reload });
  let standing: SignIn = "current";
  return atWork(
    server,
    (sync) =>
      Effect.gen(function* () {
        server.elsewhere(NEW, { body: "outra", collection: WORK });
        server.tell(server.snapshot());
        yield* TestClock.adjust(0);
        server.turn("refusing");
        standing = "over";
        sync.edit(ID, { body: "não chegou" });
        yield* TestClock.adjust(SETTLED);

        expect(sync.current()).toMatchObject({
          access: "over",
          collections: [],
          left: [{ body: "não chegou", id: ID, title: "" }],
        });
        expect(sync.current().notes.size).toBe(0);
        expect(warns()).toBe(true);

        // With new access the text goes on from here by itself.
        server.tell({ _tag: "SessionChanged" });
        yield* TestClock.adjust(SETTLED);
        server.turn("on");
        standing = "current";
        yield* TestClock.adjust("5 minutes");
        expect(sync.current()).toMatchObject({ access: "open", left: [] });
        expect(server.saved(ID)?.body).toBe("não chegou");
        expect(reload).not.toHaveBeenCalled();
      }),
    () => standing
  );
});

it("keeps nothing once its owner ended the access", () => {
  const server = withNote();
  const reload = vi.fn();
  Object.assign(location, { reload });
  let standing: SignIn = "current";
  return atWork(
    server,
    (sync) =>
      Effect.gen(function* () {
        server.turn("off");
        sync.edit(ID, { body: "não chegou" });
        yield* TestClock.adjust(SETTLED);
        server.turn("refusing");
        standing = "ended";
        server.tell({ _tag: "SessionChanged" });
        yield* TestClock.adjust(SETTLED);

        expect(sync.current().notes.size).toBe(0);
        expect(sync.current().left).toEqual([]);
        // Asking would leave the choice to whoever holds the computer.
        expect(warns()).toBe(false);
        expect(reload).toHaveBeenCalled();
      }),
    () => standing
  );
});

it("hides everything until it knows why its access changed", () => {
  const server = withNote();
  return atWork(
    server,
    (sync) =>
      Effect.gen(function* () {
        server.turn("off");
        sync.edit(ID, { body: "não chegou" });
        yield* TestClock.adjust(SETTLED);
        server.tell({ _tag: "SessionChanged" });
        yield* TestClock.adjust(0);
        expect(sync.current()).toMatchObject({ access: "checking", left: [] });
        expect(sync.current().notes.size).toBe(0);
        expect(warns()).toBe(false);

        // It still has access, so the text goes on where it was.
        server.turn("on");
        yield* TestClock.adjust("1 minute");
        expect(sync.current().access).toBe("open");
        expect(server.saved(ID)?.body).toBe("não chegou");
      }),
    () => "unknown"
  );
});

it("keeps what was being written into a collection that is deleted, and puts it nowhere else", () => {
  const server = withNote([WORK, FAMILY]);
  return atWork(server, (sync) =>
    Effect.gen(function* () {
      // One is on its way without an answer, and the other did not leave yet.
      server.turn("off");
      sync.edit(ID, { body: "resposta" });
      yield* TestClock.adjust(SETTLED);
      sync.start(NEW);
      sync.edit(NEW, { body: "nova", collection: WORK });
      server.removedElsewhere(WORK);
      yield* TestClock.adjust(0);
      server.turn("on");
      yield* TestClock.adjust("1 minute");

      for (const [id, body] of [
        [ID, "resposta"],
        [NEW, "nova"],
      ] as const) {
        expect(sync.get(id)).toMatchObject({
          body,
          state: { _tag: "Refused", reason: "NotFound" },
        });
      }
      expect(warns()).toBe(true);
      // Neither the Inbox nor the Collection that is left got any of it.
      expect(server.savedAll()).toMatchObject([
        { body: "do começo", collection: null, id: ID },
      ]);

      sync.discard(ID);
      sync.discard(NEW);
      expect(sync.current().notes.size).toBe(0);
      expect(warns()).toBe(false);
    })
  );
});

it("has no way back to a collection that is deleted during the time to undo", () => {
  const server = withNote([WORK, FAMILY]);
  return atWork(server, (sync) =>
    Effect.gen(function* () {
      sync.edit(ID, { collection: FAMILY });
      sync.flush(ID);
      yield* TestClock.adjust("1 second");
      expect(sync.get(ID)?.held).toMatchObject({ back: WORK });
      server.removedElsewhere(WORK);
      yield* TestClock.adjust(0);

      expect(sync.get(ID)).toMatchObject({ collection: FAMILY, held: null });
    })
  );
});
