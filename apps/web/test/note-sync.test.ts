import type { Note, NoteWrite } from "@pingo/domain";
import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { expect, it } from "vitest";
import type { NoteRecord } from "#notes/note-record";
import { emptyRecord, startWrite, typed } from "#notes/note-record";
import { makeServer, onPhone, WORK } from "./sync.ts";

const ID = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a001";
/** Longer than any pause before a write leaves. */
const SETTLED = "6 seconds";

/** A note of Trabalho that changed on the laptop, which the phone missed. */
const oneBehind = Effect.fnUntraced(function* (
  server: ReturnType<typeof makeServer>
) {
  server.elsewhere(ID, { body: "do laptop" });
  yield* TestClock.adjust(0);
});
const isSame = (a: NoteWrite, b: NoteWrite | undefined) =>
  a.operationId === b?.operationId && a.body === b.body;
const shared = () => {
  const server = makeServer();
  server.elsewhere(ID, { body: "ata", collection: WORK });
  return server;
};

it("saves continuous typing at least every five seconds", () => {
  const server = makeServer();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      const type = Effect.fnUntraced(function* (seconds: number) {
        for (let tick = 0; tick < seconds * 4; tick += 1) {
          sync.edit(ID, { body: `${sync.get(ID)?.body ?? ""}a` });
          yield* TestClock.adjust("250 millis");
        }
      });
      yield* type(4);
      expect(server.heard).toEqual([]);
      yield* type(2);
      expect(server.heard).toHaveLength(1);
      yield* type(5);
      expect(server.heard).toHaveLength(2);
      expect(server.saved(ID)?.body).not.toBe(sync.get(ID)?.body);

      // A pause sends the rest without waiting for the limit.
      yield* TestClock.adjust("1 second");
      expect(server.saved(ID)?.body).toBe("a".repeat(44));
    })
  );
});

it("creates one note although the answers are lost, and sends the rest", () => {
  const server = makeServer();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("deaf");
      sync.edit(ID, { body: "uma vez só" });
      yield* TestClock.adjust("2 seconds");
      sync.edit(ID, { body: "uma vez só, com mais texto" });
      yield* TestClock.adjust(SETTLED);

      // The same write again and again, never one with other text.
      const [first] = server.heard;
      expect(server.heard.length).toBeGreaterThan(2);
      expect(server.heard.every((write) => isSame(write, first))).toBe(true);

      server.turn("on");
      yield* TestClock.adjust("1 minute");
      expect(server.savedAll()).toMatchObject([
        { body: "uma vez só, com mais texto", id: ID, revision: 2 },
      ]);
      expect(sync.get(ID)?.state).toEqual({ _tag: "Confirmed" });
    })
  );
});

it("creates nothing from blank text, and keeps a note that was cleared", () => {
  const server = makeServer();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      sync.edit(ID, { body: " \n\t " });
      yield* TestClock.adjust("1 minute");
      sync.flush();
      yield* TestClock.adjust("1 minute");
      expect(server.heard).toEqual([]);

      sync.edit(ID, { title: "Só o título" });
      yield* TestClock.adjust(SETTLED);
      expect(server.saved(ID)?.title).toBe("Só o título");

      sync.edit(ID, { body: "", title: "" });
      yield* TestClock.adjust(SETTLED);
      expect(server.saved(ID)).toMatchObject({ body: "", title: "" });
    })
  );
});

it("moves a note out of work although its text changed elsewhere", () => {
  const server = shared();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      yield* oneBehind(server);

      sync.edit(ID, { collection: null });
      yield* TestClock.adjust(SETTLED);

      expect(server.saved(ID)).toMatchObject({
        body: "do laptop",
        collection: null,
      });
      expect(sync.get(ID)).toMatchObject({
        body: "do laptop",
        collection: null,
        state: { _tag: "Confirmed" },
      });
    })
  );
});

it("moves it out at once even if both changed the text, and loses neither", () => {
  const server = shared();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      yield* oneBehind(server);
      const here = sync.follow(ID);

      sync.edit(ID, { body: "ata do celular" });
      sync.edit(ID, { collection: null });
      sync.flush(ID);
      yield* TestClock.adjust(0);

      expect(server.saved(ID)).toMatchObject({
        body: "do laptop",
        collection: null,
      });
      expect(server.saved(here())).toMatchObject({
        body: "ata do celular",
        collection: null,
      });
      expect(sync.get(ID)?.state).toEqual({ _tag: "Confirmed" });
      expect(server.savedAll()).toHaveLength(2);
    })
  );
});

it("does not show at work a text that the person did not see", () => {
  const server = makeServer();
  server.elsewhere(ID, { body: "privada" });
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      yield* oneBehind(server);

      sync.edit(ID, { body: "do celular", collection: WORK });
      yield* TestClock.adjust("1 minute");

      expect(server.saved(ID)).toMatchObject({
        body: "do laptop",
        collection: null,
      });
      expect(sync.get(ID)?.collection).toBeNull();
    })
  );
});

it("moves a note out although its new text is too long to save", () => {
  const server = shared();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      const long = "x".repeat(600_000);
      sync.edit(ID, { body: long });
      yield* TestClock.adjust(SETTLED);
      sync.edit(ID, { collection: null });
      yield* TestClock.adjust(SETTLED);

      expect(server.saved(ID)).toMatchObject({ body: "ata", collection: null });
      expect(sync.get(ID)).toMatchObject({
        body: long,
        state: { _tag: "Refused", reason: "TooLong" },
      });

      // Shortening it is all that is left to do.
      sync.edit(ID, { body: "curto" });
      yield* TestClock.adjust(SETTLED);
      expect(server.saved(ID)).toMatchObject({
        body: "curto",
        collection: null,
      });
    })
  );
});

it("keeps a move that waits for the connection through news of the text", () => {
  const server = shared();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("off");
      sync.edit(ID, { collection: null });
      server.elsewhere(ID, { body: "do laptop" }, { tell: true });
      yield* TestClock.adjust(0);
      expect(sync.get(ID)).toMatchObject({
        body: "do laptop",
        collection: null,
      });
      server.turn("on");
      yield* TestClock.adjust(SETTLED);

      expect(server.heard).toHaveLength(1);
      expect(server.saved(ID)).toMatchObject({
        body: "do laptop",
        collection: null,
      });
    })
  );
});

it("sends a move that an older app gave up, and keeps its text apart", () => {
  const server = shared();
  server.elsewhere(ID, { body: "do laptop" });
  return onPhone(
    server,
    (sync) =>
      Effect.gen(function* () {
        yield* TestClock.adjust(SETTLED);

        expect(server.saved(ID)).toMatchObject({
          body: "do laptop",
          collection: null,
        });
        const copies = server.savedAll().filter(({ id }) => id !== ID);
        expect(copies).toMatchObject([
          { body: "ata do celular", collection: null },
        ]);
        expect(sync.get(copies[0]?.id ?? "")?.copyOf).toBe(ID);
      }),
    [
      {
        id: ID,
        refused: "Stale",
        retrying: false,
        saved: server.saved(ID),
        sending: undefined,
        unconfirmed: {
          baseRevision: 1,
          body: "ata do celular",
          collection: null,
          title: "",
          typedAt: 0,
          waitingSince: undefined,
        },
      },
    ]
  );
});

it("counts the hold from the first word, not from the choice", () => {
  const server = makeServer();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      sync.edit(ID, { collection: WORK });
      yield* TestClock.adjust("1 minute");
      sync.edit(ID, { body: " " });
      yield* TestClock.adjust("1 minute");
      expect(server.heard).toEqual([]);

      sync.edit(ID, { body: "começo a ditar" });
      yield* TestClock.adjust("1 second");

      expect(server.heard).toHaveLength(1);
      expect(server.heard[0]).toMatchObject({ collection: WORK });
      expect(server.heard[0]?.hold).toBeGreaterThan(4000);
      // More words do not start it again.
      sync.edit(ID, { body: "começo a ditar uma ata" });
      expect(sync.get(ID)?.held?.until).toBe(125_000);
    })
  );
});

it("starts the hold again if everything written was erased", () => {
  const server = makeServer();
  server.elsewhere(ID, { body: "" });
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      // A note that exists and is empty goes to work right away.
      sync.edit(ID, { collection: WORK });
      yield* TestClock.adjust("10 seconds");
      sync.edit(ID, { body: "engano" });
      yield* TestClock.adjust("1 second");
      sync.edit(ID, { body: "" });
      yield* TestClock.adjust("20 seconds");

      sync.edit(ID, { body: "agora sim" });
      yield* TestClock.adjust("1 second");

      const { body, hold } = server.heard.at(-1) ?? {};
      expect(body).toBe("agora sim");
      expect(hold).toBeGreaterThan(4000);
    })
  );
});

it("reveals on arrival what waited longer than the hold without a connection", () => {
  const server = makeServer();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("off");
      sync.edit(ID, { body: "do túnel", collection: WORK });
      yield* TestClock.adjust("10 seconds");
      server.turn("on");
      yield* TestClock.adjust("30 seconds");

      expect(server.heard).toMatchObject([{ body: "do túnel", hold: 0 }]);
    })
  );
});

it("keeps text that did not fit, and sends it once there is room", () => {
  const server = makeServer();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("full");
      sync.edit(ID, { body: "não coube" });
      yield* TestClock.adjust(SETTLED);
      expect(sync.get(ID)).toMatchObject({
        body: "não coube",
        state: { _tag: "Refused", reason: "Full" },
      });
      // Not again and again meanwhile.
      yield* TestClock.adjust("1 minute");
      expect(server.heard).toHaveLength(1);

      // Another text is another try, and nobody has to type one.
      sync.edit(ID, { body: "não coube, menor" });
      yield* TestClock.adjust(SETTLED);
      expect(server.heard).toHaveLength(2);
      server.turn("on");
      yield* TestClock.adjust("6 minutes");
      expect(server.savedAll()).toMatchObject([
        { body: "não coube, menor", id: ID, revision: 1 },
      ]);
      expect(sync.get(ID)?.state).toEqual({ _tag: "Confirmed" });
    })
  );
});

it("takes in a new connection without touching the notes that did not change", () => {
  const other = `${ID.slice(0, -1)}9`;
  const server = shared();
  server.elsewhere(other, { body: "outra" });
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      const before = sync.current().notes;
      server.elsewhere(other, { body: "outra, com mais" });
      server.tell(server.snapshot());
      yield* TestClock.adjust(0);

      const { notes } = sync.current();
      expect(notes).not.toBe(before);
      expect(notes.get(other)?.body).toBe("outra, com mais");
      // What was read and measured of a long text is kept with this object.
      expect(notes.get(ID)).toBe(before.get(ID));
    })
  );
});

/** What two windows that died left of one note: one only had it open. */
const base: NoteRecord = {
  ...emptyRecord(ID),
  saved: {
    body: "lista",
    collection: null,
    editedAt: 0,
    id: ID,
    revision: 1,
    title: "",
  },
};
const wrote = (body: string) => typed(base, { body }, 0);
const moved = typed(base, { collection: WORK }, 0);
it.each([
  ["open, then written", [base, wrote("lista um")], ["lista um"]],
  ["written, then open", [wrote("lista um"), base], ["lista um"]],
  [
    "written in both",
    [wrote("lista um"), wrote("lista dois")],
    ["lista um", "lista dois"],
  ],
  ["the same in both", [wrote("lista um"), wrote("lista um")], ["lista um"]],
])("takes over one note from two windows: %s", (_, records, texts) => {
  const server = makeServer();
  server.elsewhere(ID, { body: "lista" });
  return onPhone(
    server,
    (sync) =>
      Effect.gen(function* () {
        yield* TestClock.adjust(SETTLED);
        expect(server.savedAll().map(({ body }) => body)).toEqual(texts);
        expect(sync.get(ID)?.body).toBe(texts[0]);
      }),
    records
  );
});

it.each([
  ["written, then moved", [wrote("lista um"), moved]],
  ["moved, then written", [moved, wrote("lista um")]],
  [
    "moved on its way, then written",
    [startWrite(moved, "1"), wrote("lista um")],
  ],
])(
  "takes over the text of one window and the move of another: %s",
  (_, records) => {
    const server = makeServer();
    server.elsewhere(ID, { body: "lista" });
    return onPhone(
      server,
      () =>
        Effect.gen(function* () {
          yield* TestClock.adjust(SETTLED);
          expect(server.savedAll()).toMatchObject([
            { body: "lista um", collection: WORK },
          ]);
        }),
      records
    );
  }
);

it("makes no copy of a text that the other window went on from", () => {
  const server = makeServer();
  server.elsewhere(ID, { body: "lista" });
  server.elsewhere(ID, { body: "lista um" });
  const saved: Note = {
    ...(base.saved as Note),
    body: "lista um",
    revision: 2,
  };
  const wroteOn = typed({ ...base, saved }, { body: "lista um, dois" }, 0);
  return onPhone(
    server,
    () =>
      Effect.gen(function* () {
        yield* TestClock.adjust(SETTLED);
        const texts = server.savedAll().map(({ body }) => body);
        expect(texts).toEqual(["lista um, dois"]);
      }),
    [wroteOn, wrote("lista um")]
  );
});
