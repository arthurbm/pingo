import type { LifecycleState, NoteWrite } from "@pingo/domain";
import { Effect } from "effect";
import { expect, it } from "vitest";
import type { Client } from "./work.ts";
import {
  enterAs,
  failure,
  letIn,
  PRIVATE,
  phoneOf,
  run,
  write,
} from "./work.ts";

const operation = () => crypto.randomUUID();
const move = (
  client: Client,
  id: string,
  state: LifecycleState,
  operationId = operation()
) =>
  client.api.notes.changeState({
    params: { id },
    payload: { operationId, state },
  });

/** An open connection, and what its snapshot said. */
const open = async (client: Client) => {
  const live = await client.connect();
  const first = await live.next();
  if (first._tag !== "Snapshot") {
    throw new Error(first._tag);
  }
  return { first, live };
};
/** The texts a browser finds now, in its lists and in the archive. */
const found = async (client: Client) => {
  const { first, live } = await open(client);
  live.close();
  const bodies = (notes: readonly { readonly body: string }[] = []) =>
    notes.map(({ body }) => body).sort();
  return { archive: bodies(first.archive), notes: bodies(first.notes) };
};
const edit = (change: Partial<NoteWrite>): NoteWrite => ({
  baseRevision: 1,
  body: "",
  keepBoth: true,
  operationId: operation(),
  title: "",
  ...change,
});

it("archives a note where it is, for everyone who sees it, and brings it back", async () => {
  const { phone, work } = await phoneOf("ana@example.com");
  const atWork = await letIn(phone, [work]);
  const id = await run(write(phone, { body: "ata", collection: work }));
  const [mine, theirs] = await Promise.all([
    open(await enterAs("ana@example.com")),
    open(atWork),
  ]);

  const archived = await run(move(phone, id, "archived"));

  expect(archived).toMatchObject({ archived: true, collection: work, id });
  for (const { live } of [mine, theirs]) {
    // biome-ignore lint/performance/noAwaitInLoops: one after another is enough.
    expect(await live.next()).toEqual({ _tag: "NoteRemoved", archived, id });
  }
  expect(await found(phone)).toEqual({ archive: ["ata"], notes: [] });
  expect(await found(atWork)).toEqual({ archive: ["ata"], notes: [] });

  // Work may do both too, and neither changes who sees it.
  const back = await run(move(atWork, id, "active"));

  expect(back).toMatchObject({ collection: work });
  expect(back).not.toHaveProperty("archived");
  expect(await mine.live.next()).toEqual({ _tag: "NoteWritten", note: back });
  expect(await theirs.live.next()).toEqual({ _tag: "NoteWritten", note: back });
  await run(move(atWork, id, "archived"));
  expect(await found(phone)).toEqual({ archive: ["ata"], notes: [] });
});

it("takes an edit of an archived note without bringing it back", async () => {
  const { phone } = await phoneOf("bia@example.com");
  const id = await run(write(phone, { body: "antes" }));
  await run(move(phone, id, "archived"));

  // It was typed before this browser heard of the archive.
  const late = edit({ body: "depois" });
  const receipt = await run(
    phone.api.notes.write({ params: { id }, payload: late })
  );

  expect(receipt.revision).toBe(3);
  expect(await found(phone)).toEqual({ archive: ["depois"], notes: [] });
  // Two texts for one note are still a conflict, and the copy is not archived.
  expect(
    await failure(
      phone.api.notes.write({
        params: { id },
        payload: edit({ body: "outro" }),
      })
    )
  ).toBe("WriteRefused");
  expect(await found(phone)).toEqual({ archive: ["depois"], notes: ["outro"] });
});

it("does not let work archive or bring back what it may not see", async () => {
  const { phone, work } = await phoneOf("caio@example.com");
  const atWork = await letIn(phone, [work]);
  const hidden = await run(write(phone, { body: PRIVATE }));
  const away = await run(write(phone, { body: PRIVATE }));
  const thrown = await run(write(phone, { body: "ata", collection: work }));
  await run(move(phone, away, "archived"));
  await run(move(phone, thrown, "trashed"));
  const { live } = await open(atWork);

  const answers = await Promise.all(
    [hidden, away, thrown, crypto.randomUUID()].flatMap((id) =>
      (["archived", "active"] as const).map((state) =>
        run(Effect.flip(move(atWork, id, state)))
      )
    )
  );

  expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(1);
  expect(await found(phone)).toEqual({ archive: [PRIVATE], notes: [PRIVATE] });
  await run(write(phone, { body: "marca", collection: work }));
  expect(await live.next()).toMatchObject({ note: { body: "marca" } });
  expect(live.raw.join("")).not.toContain(PRIVATE);
});

it("leaves notes archived and pinned when their Collection is deleted, and takes both from work", async () => {
  const { family, phone, work } = await phoneOf("davi@example.com");
  const [shelved, top] = [
    await run(write(phone, { body: "ata", collection: work })),
    await run(write(phone, { body: "pauta", collection: work })),
  ];
  const first = { after: null, before: null };
  await run(phone.api.notes.pin({ params: { id: top }, payload: first }));
  await run(move(phone, shelved, "archived"));
  const both = await letIn(phone, [work, family]);
  const { live } = await open(both);

  await run(phone.api.collections.remove({ params: { id: work } }));

  const mine = (await open(phone)).first;
  expect(mine.archive).toMatchObject([{ body: "ata", collection: null }]);
  expect(mine.notes).toMatchObject([{ body: "pauta", collection: null }]);
  expect(mine.pins?.notes).toEqual([top]);
  // The window at work is open, and searching there finds the archive too.
  const lost = [await live.next(), await live.next()];
  expect(lost).toHaveLength(2);
  expect(lost).toEqual(
    expect.arrayContaining(
      [shelved, top].map((id) => ({ _tag: "NoteRemoved", id }))
    )
  );
  expect(await live.next()).toMatchObject({
    _tag: "CollectionsChanged",
    collections: [{ id: family }],
  });
  expect((await open(both)).first).toMatchObject({
    archive: [],
    notes: [],
    pins: { notes: [] },
  });
});
