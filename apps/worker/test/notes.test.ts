import type { NoteWrite } from "@pingo/domain";
import { Effect } from "effect";
import { expect, it } from "vitest";
import { hibernate, makeClient } from "./client.ts";

const run = Effect.runPromise;

/** An automatic save as a browser sends it. Creates a note unless told otherwise. */
const save = (write: Partial<NoteWrite>): NoteWrite => ({
  baseRevision: 0,
  body: "",
  operationId: crypto.randomUUID(),
  title: "",
  ...write,
});

it("shows a note and its later edits on the owner's other browser", async () => {
  const phone = makeClient("ana");
  const laptop = makeClient("ana");
  const live = await laptop.connect();
  expect(await live.next()).toMatchObject({ _tag: "Snapshot", notes: [] });
  const id = crypto.randomUUID();

  const created = await run(
    phone.api.notes.write({
      params: { id },
      payload: save({ body: "Comprar" }),
    })
  );

  expect(created.revision).toBe(1);
  expect(await live.next()).toEqual({
    _tag: "NoteWritten",
    note: { body: "Comprar", collection: null, id, title: "", ...created },
  });

  const edited = await run(
    phone.api.notes.write({
      params: { id },
      payload: save({
        baseRevision: created.revision,
        body: "Comprar terra",
        title: "Jardim",
      }),
    })
  );

  expect(edited.revision).toBe(2);
  expect(await live.next()).toEqual({
    _tag: "NoteWritten",
    note: {
      body: "Comprar terra",
      collection: null,
      id,
      title: "Jardim",
      ...edited,
    },
  });
});

it("creates one note when the same write arrives again", async () => {
  const phone = makeClient("bia");
  const id = crypto.randomUUID();
  const write = { params: { id }, payload: save({ body: "uma vez" }) };
  const receipt = await run(phone.api.notes.write(write));
  const next = await run(
    phone.api.notes.write({
      params: { id },
      payload: save({ baseRevision: 1, body: "uma vez só" }),
    })
  );

  expect(await run(phone.api.notes.write(write))).toEqual(receipt);

  const live = await makeClient("bia").connect();
  expect(await live.next()).toMatchObject({
    _tag: "Snapshot",
    notes: [{ body: "uma vez só", id, title: "", ...next }],
  });
});

it("applies simultaneous copies of one write once", async () => {
  const phone = makeClient("caio");
  const write = {
    params: { id: crypto.randomUUID() },
    payload: save({ body: "duplo" }),
  };

  const receipts = await Promise.all(
    Array.from({ length: 5 }, () => run(phone.api.notes.write(write)))
  );

  expect(new Set(receipts.map(({ revision }) => revision))).toEqual(
    new Set([1])
  );
  const live = await phone.connect();
  expect(await live.next()).toMatchObject({ notes: [{ revision: 1 }] });
});

it("refuses a write from an old revision and returns the saved note", async () => {
  const phone = makeClient("davi");
  const laptop = makeClient("davi");
  const id = crypto.randomUUID();
  await run(
    phone.api.notes.write({ params: { id }, payload: save({ body: "base" }) })
  );
  const winner = await run(
    phone.api.notes.write({
      params: { id },
      payload: save({ baseRevision: 1, body: "do celular" }),
    })
  );

  const refusal = await run(
    Effect.flip(
      laptop.api.notes.write({
        params: { id },
        payload: save({ baseRevision: 1, body: "do computador" }),
      })
    )
  );

  const saved = { body: "do celular", id, title: "", ...winner };
  expect(refusal).toMatchObject({
    _tag: "WriteRefused",
    reason: { _tag: "Stale", current: saved },
  });
  const live = await laptop.connect();
  expect(await live.next()).toMatchObject({ _tag: "Snapshot", notes: [saved] });
});

it("lets one of two simultaneous edits win", async () => {
  const phone = makeClient("eva");
  const id = crypto.randomUUID();
  await run(
    phone.api.notes.write({ params: { id }, payload: save({ body: "base" }) })
  );

  const results = await Promise.all(
    ["a", "b", "c"].map((body) =>
      run(
        phone.api.notes
          .write({ params: { id }, payload: save({ baseRevision: 1, body }) })
          .pipe(
            Effect.map(() => "saved"),
            Effect.catchTag("WriteRefused", () => Effect.succeed("refused"))
          )
      )
    )
  );

  expect(results.toSorted()).toEqual(["refused", "refused", "saved"]);
});

it("does not find a note that was never created", async () => {
  const phone = makeClient("fabio");

  const refusal = await run(
    Effect.flip(
      phone.api.notes.write({
        params: { id: crypto.randomUUID() },
        payload: save({ baseRevision: 3, body: "perdida" }),
      })
    )
  );

  expect(refusal).toMatchObject({ reason: { _tag: "NotFound" } });
});

it("keeps the text exactly as entered, and a cleared note", async () => {
  const phone = makeClient("gil");
  const live = await phone.connect();
  await live.next();
  const id = crypto.randomUUID();
  const body =
    "  \t# C# & `código` #123 @você\r\n\n\u00a0ação 👩🏽‍💻\u200d <b>\\n</b>  \n";

  await run(
    phone.api.notes.write({
      params: { id },
      payload: save({ body, title: " Só título " }),
    })
  );
  expect(await live.next()).toMatchObject({
    note: { body, title: " Só título " },
  });

  await run(
    phone.api.notes.write({
      params: { id },
      payload: save({ baseRevision: 1 }),
    })
  );
  expect(await live.next()).toMatchObject({
    note: { body: "", id, revision: 2, title: "" },
  });
});

it("refuses text over the limits without storing it", async () => {
  const phone = makeClient("hugo");
  const write = (text: Partial<NoteWrite>) =>
    phone.api.notes.write({
      params: { id: crypto.randomUUID() },
      payload: save(text),
    });

  const body = await run(Effect.flip(write({ body: "é".repeat(250_001) })));
  const title = await run(Effect.flip(write({ title: "a".repeat(201) })));
  await run(write({ body: "é".repeat(250_000), title: "a".repeat(200) }));

  expect(body).toMatchObject({ reason: { _tag: "TooLong" } });
  expect(title).toMatchObject({ reason: { _tag: "TooLong" } });
  const live = await phone.connect();
  expect(await live.next()).toMatchObject({ notes: [{ revision: 1 }] });
  expect(live.raw).toHaveLength(1);
});

it("keeps live connections and notes through hibernation", async () => {
  const phone = makeClient("iara");
  const live = await makeClient("iara").connect();
  await live.next();
  const id = crypto.randomUUID();
  const write = { params: { id }, payload: save({ body: "antes" }) };
  const receipt = await run(phone.api.notes.write(write));
  await live.next();

  await hibernate("iara");

  expect(await run(phone.api.notes.write(write))).toEqual(receipt);
  await run(
    phone.api.notes.write({
      params: { id },
      payload: save({ baseRevision: 1, body: "depois" }),
    })
  );
  expect(await live.next()).toMatchObject({
    note: { body: "depois", revision: 2 },
  });
});

it("recovers missed notes when a browser reconnects", async () => {
  const phone = makeClient("joana");
  const laptop = makeClient("joana");
  const dropped = await laptop.connect();
  await dropped.next();
  dropped.close();
  await run(
    phone.api.notes.write({
      params: { id: crypto.randomUUID() },
      payload: save({ body: "enquanto isso" }),
    })
  );

  const live = await laptop.connect();

  expect(await live.next()).toMatchObject({
    _tag: "Snapshot",
    notes: [{ body: "enquanto isso" }],
  });
});

it("never shows one owner's notes to another, even under the same ID", async () => {
  const lia = makeClient("lia");
  const max = makeClient("max");
  const live = await max.connect();
  await live.next();
  const id = crypto.randomUUID();

  await run(
    lia.api.notes.write({ params: { id }, payload: save({ body: "segredo" }) })
  );
  await run(
    max.api.notes.write({ params: { id }, payload: save({ body: "do Max" }) })
  );

  expect(await live.next()).toMatchObject({
    note: { body: "do Max", revision: 1 },
  });
  expect(live.raw.join("")).not.toContain("segredo");
});

it("refuses a browser without an identity", async () => {
  const stranger = makeClient();

  const refusal = await run(
    Effect.flip(
      stranger.api.notes.write({
        params: { id: crypto.randomUUID() },
        payload: save({ body: "oi" }),
      })
    )
  );

  expect(refusal._tag).toBe("Unauthenticated");
  await expect(stranger.connect()).rejects.toThrow("HTTP 401");
});
