import type { Note } from "@pingo/domain";
import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { expect, it } from "vitest";
import type { Device } from "./sync.ts";
import { atWork, makeServer, onDevice, WORK } from "./sync.ts";

const ID = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a001";
const OTHER = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a002";

const active = (id: string, body: string, revision = 1): Note =>
  ({
    body,
    collection: null,
    editedAt: 1,
    id,
    labels: [],
    revision,
    title: "",
  }) as Note;
const copyOf = (...notes: Note[]): Device => ({
  active: { notes, pins: { notes: [] } },
  records: [],
});
const bodies = (notes: Iterable<{ readonly body: string }>) =>
  Array.from(notes, ({ body }) => body).sort();

it("shows the copy until the server answers, and then only what it says", () => {
  const server = makeServer();
  server.elsewhere(ID, { body: "mudou no laptop" });
  server.turn("refusing");
  const device = copyOf(active(ID, "de ontem", 0), active(OTHER, "apagada"));
  return onDevice(
    server,
    (sync) =>
      Effect.gen(function* () {
        expect(sync.current()).toMatchObject({ complete: false, copied: true });
        expect(bodies(sync.current().notes.values())).toEqual([
          "apagada",
          "de ontem",
        ]);

        server.turn("on");
        yield* TestClock.adjust("1 second");
        expect(sync.current().complete).toBe(true);
        expect(bodies(sync.current().notes.values())).toEqual([
          "mudou no laptop",
        ]);
        expect(bodies(device.active?.notes ?? [])).toEqual(["mudou no laptop"]);
      }),
    device
  );
});

it("keeps only what the server has of active notes", () => {
  const server = makeServer();
  server.elsewhere(ID, { body: "ativa" });
  server.elsewhere(OTHER, { body: "guardada" });
  const device: Device = { records: [] };
  return onDevice(
    server,
    (sync) =>
      Effect.gen(function* () {
        yield* TestClock.adjust(0);
        expect(bodies(device.active?.notes ?? [])).toEqual([
          "ativa",
          "guardada",
        ]);

        sync.archive(OTHER);
        yield* TestClock.adjust("2 seconds");
        expect(bodies(device.active?.notes ?? [])).toEqual(["ativa"]);

        sync.throwAway(ID);
        yield* TestClock.adjust("2 seconds");
        expect(device.active?.notes).toEqual([]);
      }),
    device
  );
});

it("hides the copy once the login expired, and never the text from here", () => {
  const server = makeServer();
  server.turn("refusing");
  const device = copyOf(active(ID, "segredo"));
  return onDevice(
    server,
    (sync) =>
      Effect.gen(function* () {
        sync.edit(OTHER, { body: "escrita sem login" });
        yield* TestClock.adjust("1 second");
        expect(sync.current()).toMatchObject({
          connection: "signedOut",
          copied: false,
        });
        expect(bodies(sync.current().notes.values())).toEqual([
          "escrita sem login",
        ]);
        expect(device.active).toBeUndefined();
      }),
    device,
    "expired"
  );
});

it("keeps no copy at work", () => {
  const server = makeServer({ sees: [WORK] });
  server.elsewhere(ID, { body: "ata", collection: WORK });
  const device: Device = { records: [] };
  return atWork(
    server,
    () =>
      Effect.gen(function* () {
        yield* TestClock.adjust("2 seconds");
        expect(device.active).toBeUndefined();
      }),
    undefined,
    device
  );
});
