import type { NoteWrite } from "@pingo/domain";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LiveConnection } from "./client.ts";
import { hibernate, ring } from "./client.ts";
import type { Client } from "./work.ts";
import {
  letIn,
  mail,
  ownerOf,
  PRIVATE,
  pass,
  phoneOf,
  run,
  write,
} from "./work.ts";

beforeEach(() => mail.empty());
afterEach(() => {
  vi.useRealTimers();
});

/** The texts a browser finds when it connects now. */
const visibleTo = async (client: Client) => {
  const live = await client.connect();
  const first = await live.next();
  live.close();
  return first._tag === "Snapshot" ? first.notes.map(({ body }) => body) : [];
};

/** An open connection that already read its snapshot. */
const watching = async (client: Client) => {
  const live = await client.connect();
  await live.next();
  return live;
};

/**
 * Shares one more note at once and reads until it arrives. Everything sent
 * before it is then in `raw`, so what is not there was never sent.
 */
const readUpToNow = async (
  live: LiveConnection,
  phone: Client,
  collection: string
) => {
  const marker = `marca ${crypto.randomUUID()}`;
  await run(write(phone, { body: marker, collection }));
  const tags: string[] = [];
  while (true) {
    // biome-ignore lint/performance/noAwaitInLoops: events come in order.
    const event = await live.next();
    if (event._tag === "NoteWritten" && event.note.body === marker) {
      return tags;
    }
    tags.push(event._tag);
  }
};

/** Chooses a **Collection** right now, with the whole hold ahead. */
const send = (phone: Client, change: Partial<NoteWrite>, id = "") =>
  run(write(phone, { hold: 5000, ...change }, id));

it("holds a shared note for five seconds, then shows it with the phone gone", async () => {
  const email = "alba@example.com";
  const { phone, work } = await phoneOf(email);
  const owner = await ownerOf(phone);
  const laptop = await letIn(phone, email, [work]);
  const live = await watching(laptop);

  const id = await send(phone, { body: `${PRIVATE} talvez`, collection: work });
  // Typing goes on, and the text of the moment is what gets there.
  await send(phone, { baseRevision: 1, body: `${PRIVATE} quase` }, id);
  await send(phone, { baseRevision: 2, body: "pronto", collection: work }, id);

  expect(await readUpToNow(live, phone, work)).toEqual([]);
  expect(await visibleTo(laptop)).not.toContain("pronto");
  expect(live.raw.join("")).not.toContain(id);

  await hibernate(owner);
  pass(4500);
  await ring(owner);
  expect(await visibleTo(laptop)).not.toContain("pronto");
  pass(600);
  expect(await ring(owner)).toBe(true);

  expect(await live.next()).toMatchObject({
    _tag: "NoteWritten",
    note: { body: "pronto", id },
  });
  expect(live.raw.join("")).not.toContain(PRIVATE);
  // It is told once, and nothing of the hold itself.
  await ring(owner);
  expect(await readUpToNow(live, phone, work)).toEqual([]);
  expect(live.raw.join("")).not.toContain("until");
});

it("decides by the time, not by an alarm that is late", async () => {
  const email = "beto@example.com";
  const { phone, work } = await phoneOf(email);
  const laptop = await letIn(phone, email, [work]);
  await send(phone, { body: "ata", collection: work });

  pass(5000);

  expect(await visibleTo(laptop)).toEqual(["ata"]);
});

it("starts counting only when there is something to show", async () => {
  const email = "bela@example.com";
  const { phone, work } = await phoneOf(email);
  const owner = await ownerOf(phone);
  const laptop = await letIn(phone, email, [work]);
  const live = await watching(laptop);
  const id = await send(phone, { body: "" });
  await send(phone, { baseRevision: 1, body: "", collection: work }, id);
  pass(60_000);
  await ring(owner);

  // The words come a minute after the choice, and then go away again.
  await send(phone, { baseRevision: 2, body: `${PRIVATE} engano` }, id);
  expect(await visibleTo(laptop)).toEqual([]);
  await send(phone, { baseRevision: 3, body: " " }, id);
  pass(60_000);
  await ring(owner);
  expect(await visibleTo(laptop)).toEqual([]);
  await send(phone, { baseRevision: 4, body: "agora sim" }, id);
  expect(await visibleTo(laptop)).toEqual([]);

  pass(5000);
  expect(await ring(owner)).toBe(true);
  expect(await live.next()).toMatchObject({ note: { body: "agora sim", id } });
  expect(live.raw.join("")).not.toContain(PRIVATE);
  // From here on it is a note of that Collection, empty or not.
  await send(phone, { baseRevision: 5, body: "" }, id);
  expect(await live.next()).toMatchObject({ note: { body: "", id } });
  await send(phone, { baseRevision: 6, body: "mais", hold: 0 }, id);
  expect(await live.next()).toMatchObject({ note: { body: "mais", id } });
});

it("lets nothing out when it is undone in time", async () => {
  const email = "cora@example.com";
  const { family, phone, work } = await phoneOf(email);
  const owner = await ownerOf(phone);
  const laptop = await letIn(phone, email, [work]);
  const live = await watching(laptop);
  const id = await send(phone, { body: PRIVATE, collection: work });

  await send(phone, { baseRevision: 1, body: PRIVATE, collection: null }, id);
  // Neither does a hold interrupted by another private destination.
  const other = await send(phone, { body: PRIVATE, collection: work });
  await send(
    phone,
    { baseRevision: 1, body: PRIVATE, collection: family },
    other
  );
  pass(60_000);
  await ring(owner);

  expect(await readUpToNow(live, phone, work)).toEqual([]);
  expect(live.raw.join("")).not.toContain(PRIVATE);
  expect(live.raw.join("")).not.toContain(id);
  expect(live.raw.join("")).not.toContain(other);
  expect(await visibleTo(laptop)).not.toContain(PRIVATE);
});

it("shows at once what waited longer than that without a connection", async () => {
  const email = "davi@example.com";
  const { phone, work } = await phoneOf(email);
  const laptop = await letIn(phone, email, [work]);
  const live = await watching(laptop);

  await send(phone, { body: "do túnel", collection: work, hold: 0 });
  await send(phone, { body: "do relógio", collection: work, hold: -90_000 });

  expect([await live.next(), await live.next()]).toMatchObject([
    { _tag: "NoteWritten", note: { body: "do túnel" } },
    { _tag: "NoteWritten", note: { body: "do relógio" } },
  ]);
});

it("holds for the whole time at most, whatever the browser asks", async () => {
  const email = "enzo@example.com";
  const { phone, work } = await phoneOf(email);
  const laptop = await letIn(phone, email, [work]);
  await send(phone, { body: "demais", collection: work, hold: 1e12 });
  // An app from before the hold says nothing about it.
  await phone.fetch(`/api/notes/${crypto.randomUUID()}`, {
    body: JSON.stringify({
      baseRevision: 0,
      body: "antigo",
      collection: work,
      operationId: crypto.randomUUID(),
      title: "",
    }),
    headers: { "content-type": "application/json" },
    method: "PUT",
  });
  expect(await visibleTo(laptop)).toEqual([]);

  pass(5000);

  expect((await visibleTo(laptop)).sort()).toEqual(["antigo", "demais"]);
});

it("holds for each browser what that browser could not see yet", async () => {
  const email = "flora@example.com";
  const { family, phone, work } = await phoneOf(email);
  const owner = await ownerOf(phone);
  const both = await letIn(phone, email, [work, family]);
  const onlyWork = await letIn(phone, email, [work]);
  const onlyFamily = await letIn(phone, email, [family]);
  const id = await send(phone, { body: "v1", collection: work, hold: 0 });
  const [wide, left, right] = await Promise.all(
    [both, onlyWork, onlyFamily].map(watching)
  );
  if (!(wide && left && right)) {
    throw new Error("No connection");
  }

  await send(phone, { baseRevision: 1, body: "v2", collection: family }, id);

  // One had it already, one loses it at once and one has to wait.
  expect(await wide.next()).toMatchObject({ note: { body: "v2" } });
  expect(await left.next()).toEqual({ _tag: "NoteRemoved", id });
  expect(await visibleTo(both)).toEqual(["v2"]);
  expect(await visibleTo(onlyWork)).toEqual([]);
  expect(await visibleTo(onlyFamily)).toEqual([]);
  // Approved during the hold, so it never saw the note where it was.
  const late = await letIn(phone, email, [work, family]);
  expect(await visibleTo(late)).toEqual([]);

  // Back again before the end: who never saw it is told nothing.
  await send(phone, { baseRevision: 2, body: "v3", collection: work }, id);
  expect(await visibleTo(both)).toEqual(["v3"]);
  expect(await visibleTo(late)).toEqual([]);
  pass(5000);
  await ring(owner);

  expect(await visibleTo(late)).toEqual(["v3"]);
  expect(await visibleTo(onlyWork)).toEqual(["v3"]);
  expect(right.raw.join("")).not.toContain(id);
});
