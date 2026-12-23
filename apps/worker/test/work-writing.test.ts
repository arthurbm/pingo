import type { NoteWrite } from "@pingo/domain";
import { afterEach, expect, it, vi } from "vitest";
import { hibernate, ring } from "./client.ts";
import type { Client } from "./work.ts";
import {
  HOUR,
  letIn,
  ownerOf,
  PRIVATE,
  pass,
  phoneOf,
  put,
  raw,
  run,
  statusOf,
  write,
} from "./work.ts";

/**
 * What a **Restricted Session** may write, and what it learns from the answer.
 * The assertions read whole answers and frames, not what a client makes of them.
 */

afterEach(() => {
  vi.useRealTimers();
});

const ACCEPTED = /^200 /u;
const FIRST = /^200 \{"editedAt":\d+,"revision":1\}$/u;
const SECOND = /^200 \{"editedAt":\d+,"revision":2\}$/u;

const operation = () => crypto.randomUUID();
const save = (change: Partial<NoteWrite>): NoteWrite => ({
  baseRevision: 0,
  body: "",
  keepBoth: true,
  operationId: operation(),
  title: "",
  ...change,
});
/** The status and the whole answer to a write. */
const attempt = (client: Client, id: string, change: Partial<NoteWrite>) =>
  raw(client, `/api/notes/${id}`, put(save(change)));
const move = (
  client: Client,
  id: string,
  state: "active" | "trashed",
  operationId = operation()
) => raw(client, `/api/notes/${id}/state`, put({ operationId, state }));

/** An open connection that already read its snapshot. */
const watching = async (client: Client) => {
  const live = await client.connect();
  await live.next();
  return live;
};
/** Every **Note** a browser finds when it connects now. */
const found = async (client: Client) => {
  const live = await client.connect();
  const first = await live.next();
  live.close();
  if (first._tag !== "Snapshot") {
    throw new Error(first._tag);
  }
  return first;
};
const textsOf = async (client: Client) =>
  (await found(client)).notes.map(({ body }) => body).sort();

it("creates and edits notes in an approved collection, seen at once", async () => {
  const { phone, work } = await phoneOf("ana@example.com");
  const laptop = await letIn(phone, [work]);
  const other = await letIn(phone, [work]);
  const [mine, theirs, personal] = await Promise.all(
    [laptop, other, phone].map(watching)
  );
  const id = crypto.randomUUID();

  const created = await attempt(laptop, id, {
    body: "do trabalho",
    collection: work,
  });
  const edited = await attempt(laptop, id, {
    baseRevision: 1,
    body: "do trabalho, e mais",
  });

  expect(created).toMatch(FIRST);
  expect(edited).toMatch(SECOND);
  // It was never private, so nobody at work waits for it.
  for (const live of [mine, theirs, personal]) {
    for (const body of ["do trabalho", "do trabalho, e mais"]) {
      // biome-ignore lint/performance/noAwaitInLoops: events come in order.
      expect(await live?.next()).toMatchObject({
        _tag: "NoteWritten",
        note: { body, collection: work, id },
      });
    }
  }
  expect(await textsOf(laptop)).toEqual(["do trabalho, e mais"]);
});

it("gives one answer for everything that is out of its reach", async () => {
  const { family, phone, work } = await phoneOf("bia@example.com");
  const shared = (body: string) =>
    run(write(phone, { body, collection: work }));
  const inbox = await run(write(phone, { body: PRIVATE }));
  const home = await run(write(phone, { body: PRIVATE, collection: family }));
  const seen = await shared("comum");
  const left = await shared("já esteve aqui");
  const thrown = await shared("na lixeira");
  const erased = await shared("apagada");
  const laptop = await letIn(phone, [work]);
  expect(await textsOf(laptop)).toHaveLength(4);
  await run(
    write(phone, { baseRevision: 1, body: PRIVATE, collection: null }, left)
  );
  for (const id of [thrown, erased]) {
    // biome-ignore lint/performance/noAwaitInLoops: one after another is enough.
    await move(phone, id, "trashed");
  }
  await run(
    phone.api.notes.erase({ payload: { notes: [{ id: erased, revision: 2 }] } })
  );
  const live = await watching(laptop);

  const missing = await attempt(laptop, crypto.randomUUID(), {
    baseRevision: 1,
    body: "tentativa",
  });

  expect(missing).toBe(
    '409 {"_tag":"WriteRefused","reason":{"_tag":"NotFound"}}'
  );
  const unreachable = [inbox, home, left, thrown, erased];
  const answers = await Promise.all([
    ...[...unreachable, crypto.randomUUID()].flatMap((id) => [
      attempt(laptop, id, { baseRevision: 1, body: "x" }),
      attempt(laptop, id, { baseRevision: 7, body: "x", collection: work }),
      attempt(laptop, id, { baseRevision: 1, body: "x".repeat(600_000) }),
      move(laptop, id, "trashed"),
      move(laptop, id, "active"),
    ]),
    // Creating one where it already is.
    ...unreachable.map((id) => attempt(laptop, id, { collection: work })),
    // To the Inbox, to a hidden place and to one that does not exist.
    ...[undefined, null, family, crypto.randomUUID()].map((collection) =>
      attempt(laptop, crypto.randomUUID(), {
        body: "nova",
        ...(collection === undefined ? {} : { collection }),
      })
    ),
    ...[null, family, crypto.randomUUID()].map((collection) =>
      attempt(laptop, seen, { baseRevision: 1, body: "comum", collection })
    ),
    attempt(laptop, seen, { baseRevision: 0, body: "x", collection: null }),
    // It is not in Trash, and still nobody at work puts notes back.
    move(laptop, seen, "active"),
  ]);
  expect(answers).toEqual(answers.map(() => missing));
  const erasing = await Promise.all(
    [seen, inbox, thrown, crypto.randomUUID()].map((id) =>
      raw(laptop, "/api/trash/erase", {
        ...put({ notes: [{ id, revision: 1 }] }),
        method: "POST",
      })
    )
  );
  expect(erasing).toEqual(erasing.map(() => '403 {"_tag":"Unapproved"}'));

  // Nothing changed, for anyone.
  expect(await textsOf(laptop)).toEqual(["comum"]);
  expect(await textsOf(phone)).toEqual(["comum", PRIVATE, PRIVATE, PRIVATE]);
  await shared("marca");
  expect(await live.next()).toMatchObject({ note: { body: "marca" } });
  expect(live.raw.join("")).not.toContain(PRIVATE);
});

it("keeps the text of a conflict as a private copy, and says only that", async () => {
  const { phone, work } = await phoneOf("caio@example.com");
  const owner = await ownerOf(phone);
  await run(write(phone, { body: PRIVATE }));
  const id = await run(write(phone, { body: "base", collection: work }));
  const laptop = await letIn(phone, [work]);
  const [live, personal] = await Promise.all([laptop, phone].map(watching));
  await run(write(phone, { baseRevision: 1, body: "do celular" }, id));
  const late = save({ baseRevision: 1, body: "do trabalho", title: "Meu" });
  const send = () => raw(laptop, `/api/notes/${id}`, put(late));

  const answer = await send();

  const [current] = (await found(laptop)).notes;
  expect(current).toMatchObject({ body: "do celular", revision: 2 });
  expect(JSON.parse(answer.slice(4))).toEqual({
    _tag: "WriteRefused",
    reason: { _tag: "Stale", copy: null, current },
  });
  expect(await personal?.next()).toMatchObject({
    note: { body: "do celular" },
  });
  const heard = await personal?.next();
  expect(heard).toMatchObject({
    note: { body: "do trabalho", collection: null, title: "Meu" },
  });
  // Nobody heard the answer, so it asks again. There is still one copy.
  await hibernate(owner);
  expect(await send()).toBe(answer);
  expect(await textsOf(phone)).toEqual(["do celular", "do trabalho", PRIVATE]);

  // The copy is out of its reach, also for who can work out its ID.
  const copy = heard?._tag === "NoteWritten" ? heard.note.id : "";
  const outOfReach = await attempt(laptop, crypto.randomUUID(), {
    baseRevision: 1,
  });
  expect(await attempt(laptop, copy, { baseRevision: 1, body: "x" })).toBe(
    outOfReach
  );
  expect(await attempt(laptop, copy, { collection: work })).toBe(outOfReach);
  await run(write(phone, { body: "marca", collection: work }));
  expect(await live?.next()).toMatchObject({ note: { body: "do celular" } });
  expect(await live?.next()).toMatchObject({ note: { body: "marca" } });
  const told = [answer, ...(live?.raw ?? [])].join("");
  for (const hidden of [copy, "do trabalho", PRIVATE]) {
    expect(told).not.toContain(hidden);
  }
});

it("moves a note to Trash and hears nothing more of it", async () => {
  const { phone, work } = await phoneOf("davi@example.com");
  const id = await run(write(phone, { body: "ata", collection: work }));
  const laptop = await letIn(phone, [work]);
  const [live, personal] = await Promise.all([laptop, phone].map(watching));
  const request = operation();

  const answer = await move(laptop, id, "trashed", request);

  expect(await personal?.next()).toMatchObject({
    _tag: "NoteRemoved",
    trashed: { body: "ata", collection: null, id },
  });
  expect(await live?.next()).toEqual({ _tag: "NoteRemoved", id });
  expect(await found(laptop)).toMatchObject({ notes: [] });
  // Not when it is erased, nor where it is now.
  expect(answer).toMatch(ACCEPTED);
  expect(answer).not.toContain("eraseAt");
  const missing = await move(laptop, crypto.randomUUID(), "trashed");
  // Repeating it finds what any other note out of its reach gives.
  expect(await move(laptop, id, "trashed", request)).toBe(missing);
  expect(await move(laptop, id, "active")).toBe(missing);
  // A last edit that comes after it is not kept anywhere: this browser is told
  // so, and still has the text.
  expect(await attempt(laptop, id, { baseRevision: 1, body: "tarde" })).toBe(
    missing
  );
  expect(await textsOf(phone)).toEqual([]);
});

it("gives other work browsers the time to undo a move, and keeps its own", async () => {
  const { family, phone, work } = await phoneOf("eva@example.com");
  const owner = await ownerOf(phone);
  const laptop = await letIn(phone, [work, family]);
  const other = await letIn(phone, [family]);
  const live = await watching(other);
  const id = crypto.randomUUID();
  await attempt(laptop, id, { body: "v1", collection: work });

  await attempt(laptop, id, {
    baseRevision: 1,
    body: "v1",
    collection: family,
    hold: 5000,
  });

  expect(await textsOf(laptop)).toEqual(["v1"]);
  expect(await textsOf(other)).toEqual([]);
  // It goes on writing there meanwhile.
  expect(await attempt(laptop, id, { baseRevision: 2, body: "v2" })).toContain(
    '"revision":3'
  );
  pass(5000);
  await ring(owner);
  expect(await live.next()).toMatchObject({ note: { body: "v2", id } });
});

it("refuses a write that its access did not outlive, whatever it is about", async () => {
  const { phone, work } = await phoneOf("flora@example.com");
  const hidden = await run(write(phone, { body: PRIVATE }));
  const id = await run(write(phone, { body: "ata", collection: work }));
  const expiring = await letIn(phone, [work], 8);
  const ended = await letIn(phone, [work]);
  const accepted = save({ baseRevision: 1, body: "ata, e mais" });
  const retry = (client: Client) =>
    raw(client, `/api/notes/${id}`, put(accepted));
  expect(await retry(expiring)).toMatch(ACCEPTED);
  await run(ended.api.browser.current());
  const list = await run(phone.api.browsers.list());
  await run(phone.api.browsers.end({ params: { id: list[0]?.id ?? "" } }));

  pass(8 * HOUR + 60_000);

  for (const [client, status] of [
    [expiring, "AccessExpired"],
    [ended, "Ended"],
  ] as const) {
    // biome-ignore lint/performance/noAwaitInLoops: one browser after the other.
    const answers = await Promise.all([
      // The very write that was accepted before, whose answer was lost.
      retry(client),
      attempt(client, id, { baseRevision: 2, body: "tarde" }),
      attempt(client, id, { baseRevision: 1, body: "conflito" }),
      attempt(client, hidden, { baseRevision: 1, body: "tarde" }),
      attempt(client, crypto.randomUUID(), { body: "nova", collection: work }),
      move(client, id, "trashed"),
      move(client, crypto.randomUUID(), "trashed"),
    ]);
    expect(answers).toEqual(answers.map(() => '403 {"_tag":"Unapproved"}'));
    expect(await statusOf(client)).toEqual({ _tag: status });
  }
  expect(await textsOf(phone)).toEqual(["ata, e mais", PRIVATE]);
});

it("refuses a write to a note that moved out of its reach meanwhile", async () => {
  const { family, phone, work } = await phoneOf("gil@example.com");
  const id = await run(write(phone, { body: "ata", collection: work }));
  const laptop = await letIn(phone, [work]);
  const accepted = save({ baseRevision: 1, body: "ata, e mais" });
  const retry = () => raw(laptop, `/api/notes/${id}`, put(accepted));
  expect(await retry()).toMatch(ACCEPTED);
  await run(
    write(phone, { baseRevision: 2, body: PRIVATE, collection: family }, id)
  );
  const missing = await attempt(laptop, crypto.randomUUID(), {
    baseRevision: 1,
  });

  // Also the one that was accepted before, whose answer was lost.
  expect(await retry()).toBe(missing);
  expect(await attempt(laptop, id, { baseRevision: 2, body: "tarde" })).toBe(
    missing
  );

  // The text is not lost: it is still in that browser, which knows. A copy here
  // would let it write in the Inbox.
  expect(await textsOf(phone)).toEqual([PRIVATE]);
});

it("puts nothing in a collection that is deleted during a write, nor anywhere else", async () => {
  const { family, phone, work } = await phoneOf("hugo@example.com");
  const id = await run(write(phone, { body: "ata", collection: work }));
  const both = await letIn(phone, [work, family]);
  const only = await letIn(phone, [work]);
  const live = await watching(both);
  const accepted = save({ baseRevision: 1, body: "ata, e mais" });
  const retry = () => raw(both, `/api/notes/${id}`, put(accepted));
  const attempts = (client: Client) => [
    attempt(client, id, { baseRevision: 2, body: "tarde" }),
    attempt(client, id, { baseRevision: 1, body: "conflito" }),
    attempt(client, id, { baseRevision: 2, body: "x", collection: work }),
    attempt(client, crypto.randomUUID(), { body: "nova", collection: work }),
    move(client, id, "trashed"),
  ];
  // The deletion comes between the write and its answer, or before both.
  const [first] = await Promise.all([
    retry(),
    run(phone.api.collections.remove({ params: { id: work } })),
  ]);
  const missing = await attempt(both, crypto.randomUUID(), { baseRevision: 1 });
  expect([missing, expect.stringMatching(ACCEPTED)]).toContainEqual(first);
  const kept = ACCEPTED.test(first) ? "ata, e mais" : "ata";

  const late = await Promise.all([retry(), ...attempts(both)]);
  expect(late).toEqual(late.map(() => missing));
  const ended = await Promise.all(attempts(only));
  expect(ended).toEqual(ended.map(() => '403 {"_tag":"Unapproved"}'));

  // What was there is private now, with only what got there in time.
  expect((await found(phone)).notes).toMatchObject([
    { body: kept, collection: null, id },
  ]);
  expect((await found(phone)).trash).toEqual([]);
  expect(await textsOf(both)).toEqual([]);
  await run(
    write(
      phone,
      { baseRevision: kept === "ata" ? 1 : 2, body: "só do celular" },
      id
    )
  );
  await run(write(phone, { body: "marca", collection: family }));
  let heard = await live.next();
  while (!(heard._tag === "NoteWritten" && heard.note.body === "marca")) {
    // biome-ignore lint/performance/noAwaitInLoops: events come in order.
    heard = await live.next();
  }
  expect(live.raw.join("")).not.toContain("só do celular");
});
