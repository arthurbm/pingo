import type { CollectionChange } from "@pingo/domain";
import { afterEach, expect, it, vi } from "vitest";
import type { LiveConnection } from "./client.ts";
import { hibernate, ring } from "./client.ts";
import type { Client } from "./work.ts";
import {
  enterAs,
  failure,
  letIn,
  ownerOf,
  PRIVATE,
  pass,
  phoneOf,
  run,
  statusOf,
  write,
} from "./work.ts";

afterEach(() => {
  vi.useRealTimers();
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
const namesIn = (collections: readonly { readonly name: string }[]) =>
  collections.map(({ name }) => name);

/** The text and the place of each note that a browser finds now. */
const found = async (client: Client) => {
  const { first, live } = await open(client);
  live.close();
  return first.notes
    .map(({ body, collection }) => [body, collection])
    .sort(([a], [b]) => String(b).localeCompare(String(a)));
};
const remove = (client: Client, id: string) =>
  run(client.api.collections.remove({ params: { id } }));
const change = (client: Client, id: string, payload: CollectionChange) =>
  run(client.api.collections.change({ params: { id }, payload }));

/**
 * Shares one more note and reads until it arrives. Returns the events before
 * it, so what is not there was never sent.
 */
const readUpToNow = async (
  live: LiveConnection,
  phone: Client,
  collection: string
) => {
  const marker = `marca ${crypto.randomUUID()}`;
  await run(write(phone, { body: marker, collection }));
  const events: string[] = [];
  while (true) {
    // biome-ignore lint/performance/noAwaitInLoops: events come in order.
    const event = await live.next();
    if (event._tag === "NoteWritten" && event.note.body === marker) {
      return events;
    }
    events.push(event._tag);
  }
};

it("changes the look of a collection in every window that may see it", async () => {
  const { family, phone, work } = await phoneOf("ana@example.com");
  const laptop = await letIn(phone, [work]);
  const mine = (await open(await enterAs("ana@example.com"))).live;
  const theirs = (await open(laptop)).live;
  const look = { color: "violet", icon: "bulb", symbol: "chat" } as const;

  await change(phone, work, { ...look, name: "Cliente" });

  const seen = { ...look, id: work, name: "Cliente" };
  expect(await theirs.next()).toMatchObject({
    _tag: "CollectionsChanged",
    collections: [seen],
  });
  expect(await mine.next()).toMatchObject({
    _tag: "CollectionsChanged",
    collections: [seen, { id: family }],
  });
  // One field alone leaves the others as they are.
  await change(phone, work, { name: "Clientes" });
  expect(await theirs.next()).toMatchObject({
    collections: [{ ...seen, name: "Clientes" }],
  });

  // Work hears nothing of a Collection it may not know, or of no change.
  await change(phone, family, { name: `${PRIVATE} nova` });
  await change(phone, work, { name: "Clientes" });
  expect(await readUpToNow(theirs, phone, work)).toEqual([]);
  expect(theirs.raw.join("")).not.toContain(PRIVATE);
});

it("puts favorites first for everyone who chooses one", async () => {
  const { family, phone, work } = await phoneOf("bia@example.com");
  const laptop = await letIn(phone, [work, family]);
  const order = async (client: Client) => {
    const { first, live } = await open(client);
    live.close();
    return first.collections.map(({ favorite, id }) => [id, favorite]);
  };

  await change(phone, family, { favorite: true });

  const expected = [
    [family, true],
    [work, undefined],
  ];
  expect(await order(phone)).toEqual(expected);
  expect(await order(laptop)).toEqual(expected);
});

it("lets only a personal browser decide which collections there are", async () => {
  const { phone, work } = await phoneOf("caio@example.com");
  const laptop = await letIn(phone, [work]);
  const { collections } = laptop.api;
  const params = { id: work };
  const look = { color: "pink", icon: "book", name: "Outra" } as const;

  expect(
    await Promise.all([
      failure(collections.create({ params, payload: look })),
      failure(collections.change({ params, payload: look })),
      failure(collections.remove({ params })),
    ])
  ).toEqual(["Unapproved", "Unapproved", "Unapproved"]);

  const { first } = await open(phone);
  expect(namesIn(first.collections)).toContain("Trabalho");
  expect(
    await failure(
      phone.api.collections.change({
        params: { id: crypto.randomUUID() },
        payload: { name: "Nenhuma" },
      })
    )
  ).toBe("CollectionGone");
});

it("deletes a collection but not its notes, and work loses them at once", async () => {
  const email = "davi@example.com";
  const { family, phone, work } = await phoneOf(email);
  const ata = await run(
    write(phone, { body: `${PRIVATE} ata`, collection: work })
  );
  await run(write(phone, { body: "receita", collection: family }));
  const both = await letIn(phone, [work, family]);
  const onlyWork = await letIn(phone, [work]);
  const onlyFamily = await letIn(phone, [family]);
  const owner = await ownerOf(phone);
  const laptop = await enterAs(email);
  const [mine, wide, narrow, other] = await Promise.all(
    [laptop, both, onlyWork, onlyFamily].map(async (client) => {
      const { live } = await open(client);
      return live;
    })
  );
  if (!(mine && wide && narrow && other)) {
    throw new Error("No connection");
  }
  await hibernate(owner);

  await remove(phone, work);
  // Nothing is left to do for a retry.
  await remove(phone, work);

  // The window of a personal browser puts the notes in the Inbox by itself.
  expect(await mine.next()).toMatchObject({
    _tag: "CollectionsChanged",
    collections: [{ id: family }],
    removed: work,
  });
  expect(await found(laptop)).toEqual([
    [`${PRIVATE} ata`, null],
    ["receita", family],
  ]);
  // One that may see another Collection goes on with that one.
  expect(await wide.next()).toEqual({ _tag: "NoteRemoved", id: ata });
  const left = await wide.next();
  expect(left).toMatchObject({
    _tag: "CollectionsChanged",
    collections: [{ id: family }],
  });
  expect(JSON.stringify(left)).not.toContain(work);
  expect(await found(both)).toEqual([["receita", family]]);
  expect(await statusOf(both)).toMatchObject({ _tag: "Restricted" });
  // With nothing left to see, the access is over.
  expect(await narrow.next()).toEqual({ _tag: "SessionChanged" });
  expect(await narrow.closed).toBe(4401);
  expect(await statusOf(onlyWork)).toEqual({ _tag: "Ended" });
  await expect(onlyWork.connect()).rejects.toThrow("403");
  // Who never saw it hears nothing.
  expect(await readUpToNow(other, phone, family)).toEqual([]);
  expect(await run(phone.api.browsers.list())).toMatchObject(
    expect.arrayContaining([
      expect.objectContaining({
        access: expect.objectContaining({ collections: [family] }),
      }),
    ])
  );
});

it("shows nobody a note that was on its way to a deleted collection", async () => {
  const { family, phone, work } = await phoneOf("eva@example.com");
  const owner = await ownerOf(phone);
  const laptop = await letIn(phone, [work, family]);
  const { live } = await open(laptop);
  const id = await run(
    write(phone, { body: "quieto", collection: work, hold: 5000 })
  );

  await remove(phone, work);
  // A Pending Capture that heard of it too late.
  await run(write(phone, { body: "quieto tarde", collection: work }));
  // Text that was on its way is no conflict.
  await run(
    write(phone, { baseRevision: 1, body: "quieto mais", hold: 0 }, id)
  );
  pass(60_000);
  await ring(owner);

  expect(await readUpToNow(live, phone, family)).toEqual([
    "CollectionsChanged",
  ]);
  expect(live.raw.join("")).not.toContain("quieto");
  expect(live.raw.join("")).not.toContain(id);
  expect((await found(phone)).slice(0, 2)).toEqual([
    ["quieto tarde", null],
    ["quieto mais", null],
  ]);
});

it("goes on holding a note that left the deleted collection just before", async () => {
  const { family, phone, work } = await phoneOf("flora@example.com");
  const owner = await ownerOf(phone);
  const both = await letIn(phone, [work, family]);
  const onlyFamily = await letIn(phone, [family]);
  const id = await run(write(phone, { body: "v1", collection: work }));
  await run(
    write(
      phone,
      { baseRevision: 1, body: "v2", collection: family, hold: 5000 },
      id
    )
  );
  const waiting = (await open(onlyFamily)).live;

  await remove(phone, work);

  expect(await found(onlyFamily)).toEqual([]);
  expect(waiting.raw.join("")).not.toContain(id);
  pass(5000);
  await ring(owner);
  expect(await waiting.next()).toMatchObject({ note: { body: "v2", id } });
  expect(await found(both)).toEqual([["v2", family]]);
});

it("brings a note back from Trash to the Inbox once its collection is gone", async () => {
  const { phone, work } = await phoneOf("gil@example.com");
  const id = await run(write(phone, { body: "ata", collection: work }));
  const move = (state: "active" | "trashed") =>
    run(
      phone.api.notes.changeState({
        params: { id },
        payload: { operationId: crypto.randomUUID(), state },
      })
    );
  await move("trashed");

  await remove(phone, work);

  expect(await found(phone)).toEqual([]);
  expect(await move("active")).toMatchObject({ body: "ata", collection: null });
});
