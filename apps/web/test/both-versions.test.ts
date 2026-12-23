import { copyIdOf } from "@pingo/domain";
import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { expect, it } from "vitest";
import type { NoteRecord } from "#notes/note-record";
import type { Split } from "#notes/note-sync";
import { makeServer, onPhone, WORK } from "./sync.ts";

const ID = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a001";
/** Longer than any pause before a write leaves, and than one retry. */
const SETTLED = "6 seconds";

const withNote = (collection: string | null = null) => {
  const server = makeServer();
  server.elsewhere(ID, { body: "do começo", collection });
  return server;
};
const bodies = (server: ReturnType<typeof makeServer>) =>
  server
    .savedAll()
    .map(({ body }) => body)
    .toSorted();

it("keeps both versions, and the editor goes on in the copy", () => {
  const server = withNote(WORK);
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      const splits: Split[] = [];
      sync.onSplit((split) => splits.push(split));
      const here = sync.follow(ID);
      server.elsewhere(ID, { body: "do laptop" });

      sync.edit(here(), { body: "do celular" });
      yield* TestClock.adjust(SETTLED);
      const copy = here();
      expect(splits).toEqual([{ copy, of: ID }]);
      expect(sync.get(ID)).toMatchObject({ body: "do laptop" });
      expect(sync.get(copy)).toMatchObject({
        body: "do celular",
        collection: null,
        copyOf: ID,
        state: { _tag: "Confirmed" },
      });

      // The same editor writes on, and the note it left stays as it is.
      sync.edit(here(), { body: "do celular, e mais" });
      yield* TestClock.adjust(SETTLED);
      expect(bodies(server)).toEqual(["do celular, e mais", "do laptop"]);

      // The person knows now.
      sync.tell(copy);
      expect(sync.get(copy)?.copyOf).toBeNull();
    })
  );
});

it("makes one copy although its answer is lost, with what was typed since", () => {
  const server = withNote();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      const here = sync.follow(ID);
      server.elsewhere(ID, { body: "do laptop" });
      server.turn("deaf");
      sync.edit(ID, { body: "do celular" });
      yield* TestClock.adjust("2 seconds");
      sync.edit(here(), { body: "do celular, e mais" });
      yield* TestClock.adjust(SETTLED);
      expect(server.heard.length).toBeGreaterThan(1);
      expect(sync.get(here())?.body).toBe("do celular, e mais");

      server.turn("on");
      yield* TestClock.adjust("1 minute");
      expect(bodies(server)).toEqual(["do celular, e mais", "do laptop"]);
      expect(sync.get(here())?.body).toBe("do celular, e mais");
      expect(sync.get(ID)?.body).toBe("do laptop");
    })
  );
});

it("still says that it is a copy after a snapshot from before it", () => {
  const server = withNote();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      const here = sync.follow(ID);
      server.elsewhere(ID, { body: "do laptop" });
      const before = server.snapshot();
      sync.edit(ID, { body: "do celular" });
      yield* TestClock.adjust(SETTLED);
      server.tell(before);
      yield* TestClock.adjust(0);

      expect(sync.current().notes.get(here())).toMatchObject({
        body: "do celular",
        copyOf: ID,
      });
    })
  );
});

it("makes no copy of the same text, or of a move", () => {
  const server = withNote(WORK);
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.elsewhere(ID, { body: "igual" });
      sync.edit(ID, { body: "igual" });
      yield* TestClock.adjust(SETTLED);
      server.elsewhere(ID, { body: "do laptop" });
      sync.edit(ID, { collection: null });
      yield* TestClock.adjust(SETTLED);

      expect(server.savedAll()).toMatchObject([
        { body: "do laptop", collection: null, id: ID },
      ]);
      expect(sync.get(ID)).toMatchObject({
        copyOf: null,
        state: { _tag: "Confirmed" },
      });
    })
  );
});

it.each(["changed", "trashed"])(
  "keeps the text here while there is no room for its copy: %s",
  (what) => {
    const server = withNote(WORK);
    return onPhone(server, (sync) =>
      Effect.gen(function* () {
        server.turn("full");
        if (what === "trashed") {
          server.movedElsewhere(ID, "trashed", { tell: true });
        } else {
          server.elsewhere(ID, { body: "do laptop" });
        }
        sync.edit(ID, { body: "do celular", collection: null });
        yield* TestClock.adjust("1 minute");
        expect(sync.current().notes.get(ID)).toMatchObject({
          body: "do celular",
          state: { _tag: "Refused", reason: "Full" },
        });
        // It waits, and asks again only now and then.
        expect(server.heard.length).toBeLessThan(4);

        server.turn("on");
        yield* TestClock.adjust("6 minutes");
        expect(bodies(server)).toEqual([
          "do celular",
          what === "trashed" ? "do começo" : "do laptop",
        ]);
      })
    );
  }
);

it("remembers a copy nobody heard of after the app closes", () => {
  const server = withNote();
  const device: NoteRecord[] = [];
  const copies = () => device.filter(({ copyOf }) => copyOf === ID);
  return onPhone(
    server,
    (sync) =>
      Effect.gen(function* () {
        server.elsewhere(ID, { body: "do laptop" });
        sync.edit(ID, { body: "do celular" });
        yield* TestClock.adjust(SETTLED);
        expect(copies()).toHaveLength(1);
      }),
    device
  ).then(() =>
    onPhone(
      server,
      (sync) =>
        Effect.gen(function* () {
          const [copy] = copies();
          const id = copy?.id ?? "";
          expect(sync.get(id)).toMatchObject({
            body: "do celular",
            copyOf: ID,
          });
          sync.tell(id);
          yield* TestClock.adjust(SETTLED);
          expect(copies()).toEqual([]);
          expect(server.savedAll()).toHaveLength(2);
        }),
      device
    )
  );
});

it("moves offline typing to a copy when the note went to Trash elsewhere", () => {
  const server = withNote();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      const here = sync.follow(ID);
      server.turn("off");
      sync.edit(ID, { body: "escrito no túnel" });
      server.movedElsewhere(ID, "trashed", { tell: true });
      yield* TestClock.adjust(SETTLED);
      // Not in sight only in Trash: this text is nowhere else.
      expect(sync.current().notes.get(ID)?.body).toBe("escrito no túnel");

      server.turn("on");
      yield* TestClock.adjust("1 minute");
      expect(sync.current().notes.get(here())).toMatchObject({
        body: "escrito no túnel",
        copyOf: ID,
      });
      expect(sync.current().notes.has(ID)).toBe(false);
      expect(sync.current().trash.get(ID)?.body).toBe("do começo");
      expect(server.saved(ID)?.eraseAt).toBeDefined();
    })
  );
});

it("moves it to a copy too when the note was erased for good", () => {
  const server = withNote();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      const here = sync.follow(ID);
      server.turn("off");
      sync.edit(ID, { title: "Só o título" });
      server.erasedElsewhere(ID);
      yield* TestClock.adjust(SETTLED);
      server.turn("on");
      yield* TestClock.adjust("1 minute");

      expect(server.savedAll()).toMatchObject([
        { body: "do começo", id: here(), title: "Só o título" },
      ]);
      expect([...sync.current().notes.keys()]).toEqual([here()]);
    })
  );
});

it("creates nothing again with a late retry of an erased note", () => {
  const server = makeServer();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("deaf");
      sync.edit(ID, { body: "chegou, sem resposta" });
      yield* TestClock.adjust("2 seconds");
      expect(server.saved(ID)).toBeDefined();
      server.erasedElsewhere(ID);
      server.turn("on");
      yield* TestClock.adjust("1 minute");

      expect(server.savedAll()).toEqual([]);
      expect(sync.current().notes.size).toBe(0);
    })
  );
});

it("sends once more what an app from before copies had under way", () => {
  const server = withNote();
  server.elsewhere(ID, { body: "do laptop" });
  const operationId = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0c001";
  const text = { baseRevision: 1, body: "do celular", title: "" };
  return onPhone(
    server,
    () =>
      Effect.gen(function* () {
        yield* TestClock.adjust(SETTLED);
        expect(bodies(server)).toEqual(["do celular", "do laptop"]);
        // That first write said nothing about copies, so it made none.
        expect(server.saved(copyIdOf(operationId))).toBeUndefined();
      }),
    [
      {
        id: ID,
        refused: undefined,
        retrying: true,
        saved: undefined,
        sending: { ...text, operationId },
        unconfirmed: { ...text, typedAt: 0, waitingSince: undefined },
      },
    ]
  );
});
