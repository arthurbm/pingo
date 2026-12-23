import type { Duration } from "effect";
import { Effect, Stream } from "effect";
import { TestClock } from "effect/testing";
import { expect, it } from "vitest";
import type { NoteSync } from "#notes/note-sync";
import { revealOf } from "#notes/reveal";
import { visibilityOf } from "#notes/visibility";
import { FAMILY, makeServer, onPhone, WORK } from "./sync.ts";

const ID = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a001";
const SETTLED = "6 seconds";

/** What the control says once the time to undo is over. */
const said = (sync: NoteSync["Service"], hold: { first: boolean } | null) => {
  const note = sync.get(ID);
  return note && visibilityOf(sync.current(), note, hold);
};

it("says that work can still see a note until the server took it away", () => {
  const server = makeServer();
  server.elsewhere(ID, { body: "ata", collection: WORK });
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      expect(said(sync, null)).toBe("visible");
      server.turn("off");

      sync.edit(ID, { collection: null });
      expect(said(sync, null)).toBe("leaving");
      yield* TestClock.adjust(SETTLED);
      expect(said(sync, null)).toBe("leaving");
      // Another private place changes nothing while the first may be on its way.
      sync.edit(ID, { collection: FAMILY });
      expect(said(sync, null)).toBe("leaving");

      server.turn("on");
      yield* TestClock.adjust("1 minute");
      expect(server.saved(ID)?.collection).toBe(FAMILY);
      expect(said(sync, null)).toBe("personal");
    })
  );
});

it("does not say that a note is at work before the server has it there", () => {
  const server = makeServer();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("off");
      sync.edit(ID, { collection: WORK });
      expect(said(sync, null)).toBe("arriving");
      sync.edit(ID, { body: "ata" });
      expect(said(sync, { first: true })).toBe("held");
      yield* TestClock.adjust(SETTLED);
      expect(said(sync, null)).toBe("arriving");

      // It may have arrived, even if nobody answered.
      sync.edit(ID, { collection: null });
      expect(said(sync, null)).toBe("leaving");
      sync.edit(ID, { collection: WORK });

      server.turn("on");
      yield* TestClock.adjust("1 minute");
      expect(said(sync, null)).toBe("visible");
    })
  );
});

it("does not count as unseen a note that never quite left work", () => {
  const server = makeServer();
  server.elsewhere(ID, { body: "ata", collection: WORK });
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      server.turn("off");
      sync.edit(ID, { collection: null });
      yield* TestClock.adjust(SETTLED);

      sync.edit(ID, { collection: WORK });

      expect(sync.get(ID)?.held).toMatchObject({ back: null, seen: true });
    })
  );
});

/** Moves the clock, and lets everything that follows from it happen. */
const pass = (time: Duration.Input) =>
  Effect.andThen(
    TestClock.adjust(time),
    Effect.repeat(TestClock.adjust(0), { times: 9 })
  );

/** Every moment of the reveal, for as long as the test runs. */
const reveals = (sync: NoteSync["Service"]) => {
  const seen: { readonly turn: number; readonly waiting: boolean }[] = [];
  return Stream.runForEach(revealOf(sync.changes, ID), (moment) =>
    Effect.sync(() => seen.push(moment))
  ).pipe(Effect.forkScoped, Effect.andThen(pass(0)), Effect.as(seen));
};

it("marks the moment when the server shows a note at work, and once", () => {
  const server = makeServer();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      const seen = yield* reveals(sync);
      sync.edit(ID, { body: "ata", collection: WORK });
      sync.flush(ID);
      yield* pass("4900 millis");
      expect(seen.at(-1)).toEqual({ turn: 0, waiting: true });
      yield* pass("200 millis");
      expect(seen.at(-1)).toEqual({ turn: 1, waiting: false });

      // Writing more in it is not another reveal.
      sync.edit(ID, { body: "ata da reunião" });
      yield* pass("10 seconds");
      expect(seen.at(-1)).toEqual({ turn: 1, waiting: false });
    }).pipe(Effect.scoped)
  );
});

it("marks nothing when the person takes the note back in time", () => {
  const server = makeServer();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      const seen = yield* reveals(sync);
      sync.edit(ID, { body: "ata", collection: WORK });
      sync.flush(ID);
      yield* pass("2 seconds");
      sync.edit(ID, { collection: null });
      sync.flush(ID);
      yield* pass("10 seconds");
      expect(seen.at(-1)).toEqual({ turn: 0, waiting: false });
    }).pipe(Effect.scoped)
  );
});

it("waits for the server, however long that takes", () => {
  const server = makeServer();
  return onPhone(server, (sync) =>
    Effect.gen(function* () {
      const seen = yield* reveals(sync);
      server.turn("off");
      sync.edit(ID, { body: "ata", collection: WORK });
      yield* pass("20 seconds");
      expect(seen.at(-1)).toEqual({ turn: 0, waiting: true });
      server.turn("on");
      yield* pass("1 minute");
      expect(seen.at(-1)).toEqual({ turn: 1, waiting: false });
    }).pipe(Effect.scoped)
  );
});
