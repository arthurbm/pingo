import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { expect, it } from "vitest";
import type { NoteSync } from "#notes/note-sync";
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
