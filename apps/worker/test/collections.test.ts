import type { NewCollection, NoteWrite } from "@pingo/domain";
import { Effect } from "effect";
import { expect, it } from "vitest";
import { makeClient, rewind } from "./client.ts";

const run = Effect.runPromise;
type Client = ReturnType<typeof makeClient>;

const WORK: NewCollection = {
  color: "blue",
  icon: "briefcase",
  name: "Trabalho",
};

const create = async (client: Client, collection = WORK) => {
  const id = crypto.randomUUID();
  await run(
    client.api.collections.create({ params: { id }, payload: collection })
  );
  return id;
};

const write = (client: Client, id: string, change: Partial<NoteWrite>) =>
  run(
    client.api.notes.write({
      params: { id },
      payload: {
        baseRevision: 0,
        body: "texto",
        operationId: crypto.randomUUID(),
        title: "",
        ...change,
      },
    })
  );

const snapshot = async (client: Client) => {
  const live = await client.connect();
  const first = await live.next();
  live.close();
  if (first._tag !== "Snapshot") {
    throw new Error(first._tag);
  }
  return first;
};

it("shows a new collection on every personal browser, visible nowhere else", async () => {
  const phone = makeClient("ana");
  const live = await makeClient("ana").connect();
  expect(await live.next()).toMatchObject({ collections: [] });

  const id = await create(phone);

  const collections = [{ ...WORK, id, sharedUntil: null }];
  expect(await live.next()).toEqual({
    _tag: "CollectionsChanged",
    collections,
  });
  // A retry of the same creation leaves a single one.
  await run(phone.api.collections.create({ params: { id }, payload: WORK }));
  expect((await snapshot(phone)).collections).toEqual(collections);
});

it("moves a note between the inbox and a collection", async () => {
  const phone = makeClient("bia");
  const work = await create(phone);
  const id = crypto.randomUUID();
  const inCollection = async () =>
    (await snapshot(phone)).notes.map(({ collection }) => collection);

  const first = await write(phone, id, {});
  expect(await inCollection()).toEqual([null]);

  const moved = await write(phone, id, { baseRevision: 1, collection: work });
  expect(await inCollection()).toEqual([work]);
  // Only the text decides where it stands among the newest.
  expect(moved.editedAt).toBe(first.editedAt);

  await write(phone, id, { baseRevision: 2, collection: null });
  expect(await inCollection()).toEqual([null]);
});

it("leaves a note where it is when an older app edits it", async () => {
  const phone = makeClient("caio");
  const work = await create(phone);
  const id = crypto.randomUUID();
  await write(phone, id, { collection: work });

  await write(phone, id, { baseRevision: 1, body: "sem destino" });

  expect((await snapshot(phone)).notes).toMatchObject([
    { body: "sem destino", collection: work },
  ]);
});

it("keeps text aimed at an unknown collection in the private inbox", async () => {
  const phone = makeClient("duda");

  await write(phone, crypto.randomUUID(), { collection: crypto.randomUUID() });

  expect((await snapshot(phone)).notes).toMatchObject([
    { body: "texto", collection: null },
  ]);
});

it("puts the notes saved before collections existed in the inbox", async () => {
  const phone = makeClient("eva");
  await write(phone, crypto.randomUUID(), { body: "de antes" });
  await rewind("eva", 3);

  const { collections, notes } = await snapshot(phone);

  expect(notes).toMatchObject([{ body: "de antes", collection: null }]);
  expect(collections).toEqual([]);
});
