import { Effect, Layer, Stream } from "effect";
import { TestClock } from "effect/testing";
import { Query } from "effect/ui";
import { expect, it } from "vitest";
import { missingFrom } from "#notes/absence";
import { NoteHold } from "#notes/hold-left";
import { NoteSync } from "#notes/note-sync";
import type { SaveStatus } from "#notes/save-status";
import { NoteSaveStatus } from "#notes/save-status";
import { makeServer, onPhone, WORK } from "./sync.ts";

const ID = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a001";

/** Moves the clock in steps, so the screen hears each change when it happens. */
const pass = Effect.fnUntraced(function* (millis: number) {
  for (let passed = 0; passed < millis; passed += 50) {
    yield* TestClock.adjust(50);
  }
});

/** Runs a test with all that the screen was told about the note so far. */
const onScreen = (
  server: ReturnType<typeof makeServer>,
  test: (
    sync: NoteSync["Service"],
    said: { readonly holds: unknown[]; readonly statuses: SaveStatus[] }
  ) => Effect.Effect<void>
) =>
  onPhone(server, (sync) =>
    Effect.gen(function* () {
      const said = { holds: [] as unknown[], statuses: [] as SaveStatus[] };
      const holds = (yield* NoteHold)({ id: ID });
      const statuses = (yield* NoteSaveStatus)({ id: ID });
      yield* Effect.forkScoped(
        Stream.runForEach(holds, (hold) =>
          Effect.sync(() => said.holds.push(hold))
        )
      );
      yield* Effect.forkScoped(
        Stream.runForEach(statuses, (status) =>
          Effect.sync(() => said.statuses.push(status))
        )
      );
      yield* pass(100);
      yield* test(sync, said);
    }).pipe(
      Effect.scoped,
      Effect.provide(
        Layer.mergeAll(NoteHold.layer, NoteSaveStatus.layer).pipe(
          Layer.provide(Layer.succeed(NoteSync, sync)),
          Layer.provideMerge(Query.layer())
        )
      )
    )
  );

it("counts down until a note shows at work, and stops a little before", () =>
  onScreen(makeServer(), (sync, { holds }) =>
    Effect.gen(function* () {
      sync.edit(ID, { collection: WORK });
      yield* pass(10_000);
      // There is nothing to undo yet.
      expect(holds).toEqual([null]);

      sync.edit(ID, { body: "ata" });
      yield* pass(4400);
      expect(holds.slice(1)).toEqual(
        [5, 4, 3, 2, 1].map((seconds) => ({
          first: true,
          seconds,
          until: sync.get(ID)?.held?.until,
        }))
      );
      yield* pass(150);
      expect(holds.at(-1)).toBeNull();
    })
  ));

it("says nothing new while someone pauses to think, and saved after a stop", () =>
  onScreen(makeServer(), (sync, { statuses }) =>
    Effect.gen(function* () {
      for (const body of ["começo", "começo um", "começo um dois"]) {
        sync.edit(ID, { body });
        yield* pass(1500);
        expect(sync.get(ID)?.state).toEqual({ _tag: "Confirmed" });
      }
      expect(statuses).toEqual(["blank", "saving"]);

      yield* pass(1000);
      expect(statuses).toEqual(["blank", "saving", "saved"]);
    })
  ));

it("says that a save got no answer and is being tried again", () => {
  const server = makeServer();
  return onScreen(server, (sync, { statuses }) =>
    Effect.gen(function* () {
      server.turn("deaf");
      sync.edit(ID, { body: "uma vez só" });
      yield* pass(2000);
      expect(statuses.at(-1)).toBe("retrying");

      server.turn("on");
      yield* pass(60_000);
      expect(statuses.at(-1)).toBe("saved");
    })
  );
});

it("says that a limit was reached, and sends the text once it is over", () => {
  const server = makeServer();
  return onScreen(server, (sync, { statuses }) =>
    Effect.gen(function* () {
      server.turn("limited");
      sync.edit(ID, { body: "depressa demais" });
      yield* pass(10_000);
      expect(statuses.at(-1)).toBe(120);
      // As long as the server says, and not what the app believes.
      expect(missingFrom(sync.current())).toContain("tries again in 2 min");
      expect(missingFrom(sync.current())).not.toContain("Offline");
      // Nothing asks before that.
      expect(server.heard).toHaveLength(1);

      server.turn("on");
      yield* pass(115_000);
      expect(statuses.at(-1)).toBe("saved");
      expect(missingFrom(sync.current())).toBeUndefined();
    })
  );
});
