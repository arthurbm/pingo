import { Effect, Stream } from "effect";
import { TestClock } from "effect/testing";
import { expect, it } from "vitest";
import { arrivals } from "#notes/arrivals";
import { delivered } from "#notes/deliveries";
import type { NoteSync } from "#notes/note-sync";
import { troubleOf } from "#notes/note-trouble";
import { atWork, FAMILY, makeServer, onPhone, WORK } from "./sync.ts";

const ID = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a001";
const OTHER = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a002";
/** The server refuses it. */
const TOO_LONG = "x".repeat(600_000);

/** Everything a stream said since the test started to listen. */
const listen = <A>(stream: Stream.Stream<A>) => {
  const said: A[] = [];
  return Stream.runForEach(stream, (value) =>
    Effect.sync(() => said.push(value))
  ).pipe(
    Effect.forkScoped,
    Effect.andThen(TestClock.adjust(0)),
    Effect.as(said)
  );
};

type Sync = NoteSync["Service"];
const run = (
  server: ReturnType<typeof makeServer>,
  test: (sync: Sync) => Effect.Effect<void, never, never>
) => onPhone(server, test);

const troubleIn = (sync: Sync, id = ID) => listen(troubleOf(sync.changes, id));

it("says once that a queue of many notes was delivered", () => {
  const server = makeServer();
  return run(server, (sync) =>
    Effect.gen(function* () {
      const said = yield* listen(delivered(sync.changes));
      server.turn("off");
      sync.edit(ID, { body: "primeira" });
      sync.edit(OTHER, { body: "segunda" });
      yield* TestClock.adjust("3 seconds");
      expect(said).toEqual([]);

      server.turn("on");
      yield* TestClock.adjust("1 minute");
      expect(said).toEqual([2]);
    }).pipe(Effect.scoped)
  );
});

it("says nothing of an ordinary save, nor of a note that was refused", () => {
  const server = makeServer();
  return run(server, (sync) =>
    Effect.gen(function* () {
      const said = yield* listen(delivered(sync.changes));
      sync.edit(ID, { body: "de sempre" });
      yield* TestClock.adjust("10 seconds");
      expect(server.saved(ID)?.body).toBe("de sempre");

      server.turn("off");
      sync.edit(ID, { body: "daqui" });
      yield* TestClock.adjust("3 seconds");
      sync.edit(ID, { body: TOO_LONG });
      server.turn("on");
      yield* TestClock.adjust("1 minute");
      expect(sync.get(ID)?.state._tag).toBe("Refused");
      expect(said).toEqual([]);
    }).pipe(Effect.scoped)
  );
});

it("tells what another browser wrote, and not what was written here", () => {
  const server = makeServer();
  server.elsewhere(OTHER, { body: "já estava" });
  return run(server, (sync) =>
    Effect.gen(function* () {
      const said = yield* listen(arrivals(sync.changes));
      sync.edit(ID, { body: "daqui" });
      yield* TestClock.adjust("10 seconds");
      expect(said).toEqual([]);

      const THIRD = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a003";
      server.elsewhere(THIRD, { body: "do laptop" }, { tell: true });
      yield* TestClock.adjust(0);
      server.elsewhere(THIRD, { body: "do laptop, com mais" }, { tell: true });
      yield* TestClock.adjust(0);
      expect(said).toEqual([[THIRD]]);

      // Nor one that comes back from Trash.
      server.movedElsewhere(THIRD, "trashed", { tell: true });
      yield* TestClock.adjust(0);
      server.movedElsewhere(THIRD, "active", { tell: true });
      yield* TestClock.adjust(0);
      expect(said).toEqual([[THIRD]]);
    }).pipe(Effect.scoped)
  );
});

it("calls nothing new at work that was written there", () => {
  const server = makeServer({ sees: [WORK, FAMILY] });
  return atWork(server, (sync) =>
    Effect.gen(function* () {
      const said = yield* listen(arrivals(sync.changes));
      sync.start(ID);
      yield* TestClock.adjust(0);
      sync.edit(ID, { body: "daqui" });
      sync.edit(ID, { collection: FAMILY });
      yield* TestClock.adjust("10 seconds");
      expect(server.saved(ID)?.body).toBe("daqui");
      expect(said).toEqual([]);

      server.elsewhere(
        OTHER,
        { body: "do celular", collection: WORK },
        { tell: true }
      );
      yield* TestClock.adjust(0);
      expect(said).toEqual([[OTHER]]);
    }).pipe(Effect.scoped)
  );
});

it("calls a send slow only after two seconds, until its answer", () => {
  const server = makeServer();
  return run(server, (sync) =>
    Effect.gen(function* () {
      const said = yield* troubleIn(sync);
      server.turn("slow");
      sync.edit(ID, { body: "devagar" });
      // It leaves 800 ms after the last key.
      yield* TestClock.adjust("2700 millis");
      expect(said).toEqual([null]);
      yield* TestClock.adjust("200 millis");
      expect(said).toEqual([null, "slow"]);
      yield* TestClock.adjust("4 seconds");
      expect(said).toEqual([null, "slow", null]);
    }).pipe(Effect.scoped)
  );
});

it("tells apart what waits for a connection and what was refused", () => {
  const server = makeServer();
  return run(server, (sync) =>
    Effect.gen(function* () {
      const here = yield* troubleIn(sync);
      const elsewhere = yield* troubleIn(sync, OTHER);
      server.turn("off");
      sync.edit(ID, { body: "daqui" });
      yield* TestClock.adjust("3 seconds");
      expect(here).toEqual([null, "unreachable"]);
      expect(elsewhere).toEqual([null, "unreachable"]);

      sync.edit(ID, { body: TOO_LONG });
      server.turn("on");
      yield* TestClock.adjust("1 minute");
      // Only the editor of that note can say why and offer a way out.
      expect(here.at(-1)).toBe("refused");
      expect(elsewhere.at(-1)).toBe(null);
    }).pipe(Effect.scoped)
  );
});
