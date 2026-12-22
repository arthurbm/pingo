import type { LiveEvent, Note, NoteWrite } from "@pingo/domain";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { hibernate, nextRing, ring } from "./client.ts";
import type { Client } from "./work.ts";
import {
  DAY,
  enterAs,
  letIn,
  ownerOf,
  PRIVATE,
  pass,
  phoneOf,
  put,
  raw,
  run,
  write,
} from "./work.ts";

afterEach(() => {
  vi.useRealTimers();
});

const operation = () => crypto.randomUUID();

const move = (
  client: Client,
  id: string,
  state: "active" | "trashed",
  operationId = operation()
) =>
  client.api.notes.changeState({
    params: { id },
    payload: { operationId, state },
  });
const trash = (client: Client, id: string) => run(move(client, id, "trashed"));
const restore = (client: Client, id: string) => run(move(client, id, "active"));

/** An open connection, and what its snapshot said. */
const open = async (client: Client) => {
  const live = await client.connect();
  const first = await live.next();
  if (first._tag !== "Snapshot") {
    throw new Error(first._tag);
  }
  return { first, live };
};
const bodies = (notes: readonly Note[] = []) =>
  notes.map(({ body }) => body).sort();
/** The texts a browser finds now, in its lists and in **Trash**. */
const found = async (client: Client) => {
  const { first, live } = await open(client);
  live.close();
  return { notes: bodies(first.notes), trash: bodies(first.trash) };
};

/** An edit that asks for a copy if it comes too late. */
const edit = (change: Partial<NoteWrite>): NoteWrite => ({
  baseRevision: 1,
  body: "",
  keepBoth: true,
  operationId: operation(),
  title: "",
  ...change,
});
const send = (client: Client, id: string, payload: NoteWrite) =>
  client.api.notes.write({ params: { id }, payload });
const refused = (client: Client, id: string, payload: NoteWrite) =>
  run(
    Effect.map(Effect.flip(send(client, id, payload)), (error) =>
      error._tag === "WriteRefused" ? error.reason : error
    )
  );

it("takes a note away from work at once, and gives it back in the Inbox", async () => {
  const { phone, work } = await phoneOf("ana@example.com");
  const laptop = await enterAs("ana@example.com");
  const atWork = await letIn(phone, [work]);
  const id = await run(write(phone, { body: "ata", collection: work }));
  const [mine, theirs] = await Promise.all([open(laptop), open(atWork)]);
  expect(bodies(theirs.first.notes)).toEqual(["ata"]);
  const now = Date.now();

  const trashed = await trash(phone, id);

  expect(trashed).toMatchObject({ body: "ata", collection: null, id });
  expect(Math.round(((trashed.eraseAt ?? 0) - now) / DAY)).toBe(30);
  expect(await mine.live.next()).toEqual({ _tag: "NoteRemoved", id, trashed });
  expect(await theirs.live.next()).toEqual({ _tag: "NoteRemoved", id });
  expect(await found(laptop)).toEqual({ notes: [], trash: ["ata"] });

  const restored = await restore(laptop, id);

  expect(restored).toMatchObject({ body: "ata", collection: null, id });
  expect(restored).not.toHaveProperty("eraseAt");
  expect(await mine.live.next()).toEqual({
    _tag: "NoteWritten",
    note: restored,
  });
  expect(await found(phone)).toEqual({ notes: ["ata"], trash: [] });
  // Work hears nothing of the way back, and never of Trash.
  await run(write(phone, { body: "marca", collection: work }));
  expect(await theirs.live.next()).toMatchObject({ note: { body: "marca" } });
  const { first, live } = await open(atWork);
  expect(bodies(first.notes)).toEqual(["marca"]);
  expect([...theirs.live.raw, ...live.raw].join("")).not.toContain("rash");
});

it("undoes nothing with a late retry", async () => {
  const { phone } = await phoneOf("bia@example.com");
  const id = await run(write(phone, { body: "vai e volta" }));
  const late = operation();
  await run(move(phone, id, "trashed", late));
  await restore(phone, id);

  expect(await run(move(phone, id, "trashed", late))).toMatchObject({
    revision: 3,
  });

  expect(await found(phone)).toEqual({ notes: ["vai e volta"], trash: [] });
  // Deleted on two devices at once, it has one date and one way back.
  const once = await trash(phone, id);
  pass(DAY);
  expect(await trash(phone, id)).toEqual(once);
});

it("keeps in one private copy what was typed for a trashed note", async () => {
  const { phone, work } = await phoneOf("caio@example.com");
  const laptop = await enterAs("caio@example.com");
  const atWork = await letIn(phone, [work]);
  const id = await run(write(phone, { body: "ata", collection: work }));
  await trash(phone, id);
  const { live } = await open(atWork);
  const typed = edit({ body: `ata, ${PRIVATE}`, collection: work, hold: 0 });

  const reason = await refused(laptop, id, typed);

  expect(reason).toMatchObject({
    _tag: "NotFound",
    copy: { body: `ata, ${PRIVATE}`, collection: null, revision: 1 },
  });
  // The answer was lost, and the retry comes after an eviction.
  await hibernate(await ownerOf(phone));
  expect(await refused(laptop, id, typed)).toEqual(reason);
  expect(await found(phone)).toEqual({
    notes: [`ata, ${PRIVATE}`],
    trash: ["ata"],
  });
  // What Trash says already needs no copy.
  expect(await refused(laptop, id, edit({ body: "ata" }))).toEqual({
    _tag: "NotFound",
    copy: null,
  });
  await run(write(phone, { body: "marca", collection: work }));
  expect(await live.next()).toMatchObject({ note: { body: "marca" } });
  expect(live.raw.join("")).not.toContain(PRIVATE);
});

it("does not bring back a copy that was thrown away before the retry", async () => {
  const { phone } = await phoneOf("davi@example.com");
  const laptop = await enterAs("davi@example.com");
  const id = await run(write(phone, { body: "ata" }));
  await trash(phone, id);
  const typed = edit({ body: "ata maior" });
  const reason = await refused(laptop, id, typed);
  const copy = "copy" in reason ? reason.copy : null;
  const { revision } = await trash(phone, copy?.id ?? "");

  expect(await refused(laptop, id, typed)).toMatchObject({ copy: null });
  await run(
    phone.api.notes.erase({
      payload: { notes: [{ id: copy?.id ?? "", revision }] },
    })
  );
  expect(await refused(laptop, id, typed)).toMatchObject({ copy: null });

  expect(await found(phone)).toEqual({ notes: [], trash: ["ata"] });
});

it("erases a note after 30 days although nobody opens Pingo", async () => {
  const { phone } = await phoneOf("eva@example.com");
  const owner = await ownerOf(phone);
  const id = crypto.randomUUID();
  const create = edit({ baseRevision: 0, body: "antiga" });
  await run(send(phone, id, create));
  const { eraseAt } = await trash(phone, id);
  // Nobody is connected, so only this can wake it.
  expect(await nextRing(owner)).toBe(eraseAt);
  pass(DAY);
  const younger = await run(write(phone, { body: "mais nova" }));
  await trash(phone, younger);
  await hibernate(owner);

  pass(28 * DAY);
  await ring(owner);
  expect(await found(phone)).toEqual({
    notes: [],
    trash: ["antiga", "mais nova"],
  });
  pass(DAY);
  expect(await ring(owner)).toBe(true);
  expect(await found(phone)).toEqual({ notes: [], trash: ["mais nova"] });

  // Undo comes too late, and so does every retry of that time.
  expect(await run(Effect.flip(move(phone, id, "active")))).toMatchObject({
    reason: { _tag: "NotFound" },
  });
  expect(await refused(phone, id, create)).toEqual({
    _tag: "NotFound",
    copy: null,
  });
  const { keepBoth: _, ...before } = edit({ baseRevision: 0, body: "antiga" });
  expect(await refused(phone, id, before)).toEqual({ _tag: "NotFound" });
  expect((await found(phone)).notes).toEqual([]);
  // Words that nobody else has are not a retry.
  const typed = edit({ body: "antiga, com mais" });
  await refused(phone, id, typed);
  await refused(phone, id, typed);
  expect((await found(phone)).notes).toEqual(["antiga, com mais"]);

  pass(DAY);
  expect(await ring(owner)).toBe(true);
  expect((await found(phone)).trash).toEqual([]);
});

it("erases only what the person saw in Trash", async () => {
  const { phone } = await phoneOf("fabio@example.com");
  const laptop = await enterAs("fabio@example.com");
  const [gone, back, again] = await Promise.all(
    ["apagada", "de volta", "de novo"].map((body) =>
      run(write(phone, { body }))
    )
  );
  const seen: LiveEvent[] = [];
  for (const id of [gone, back, again]) {
    // biome-ignore lint/performance/noAwaitInLoops: one after another, as a person does.
    seen.push(await trash(phone, id ?? ""));
  }
  await restore(laptop, back ?? "");
  await restore(laptop, again ?? "");
  await trash(laptop, again ?? "");
  const { live } = await open(laptop);
  const erase = phone.api.notes.erase({ payload: { notes: seen } });

  await run(erase);
  await run(erase);

  expect(await live.next()).toEqual({ _tag: "NoteRemoved", id: gone });
  expect(await found(phone)).toEqual({
    notes: ["de volta"],
    trash: ["de novo"],
  });
});

it("shows nothing at work of a note trashed during its hold", async () => {
  const { phone, work } = await phoneOf("gil@example.com");
  const owner = await ownerOf(phone);
  const atWork = await letIn(phone, [work]);
  const { live } = await open(atWork);
  const held = { body: PRIVATE, collection: work, hold: 5000 };
  const thrown = await run(write(phone, held));
  const returned = await run(write(phone, held));

  await trash(phone, thrown);
  await trash(phone, returned);
  await restore(phone, returned);
  pass(60_000);
  await ring(owner);

  await run(write(phone, { body: "marca", collection: work }));
  expect(await live.next()).toMatchObject({ note: { body: "marca" } });
  expect(live.raw).toHaveLength(2);
  expect(live.raw.join("")).not.toContain(PRIVATE);
  expect((await found(atWork)).notes).toEqual(["marca"]);
});

it("lets no work browser restore, erase or find out about Trash", async () => {
  const { phone, work } = await phoneOf("hugo@example.com");
  const atWork = await letIn(phone, [work]);
  const shared = await run(write(phone, { body: "ata", collection: work }));
  const thrown = await run(write(phone, { body: "velha", collection: work }));
  const { revision } = await trash(phone, thrown);
  const answers = async (request: (id: string) => Promise<string>) =>
    new Set([
      await request(thrown),
      await request(await run(write(phone, { body: PRIVATE }))),
      await request(crypto.randomUUID()),
    ]);
  const post = (body: object) => ({ ...put(body), method: "POST" });

  const asked = await Promise.all([
    answers((id) =>
      raw(atWork, `/api/notes/${id}`, put(edit({ body: "ata, mais" })))
    ),
    answers((id) =>
      raw(
        atWork,
        `/api/notes/${id}/state`,
        put({ operationId: operation(), state: "active" })
      )
    ),
    answers((id) =>
      raw(atWork, "/api/trash/erase", post({ notes: [{ id, revision }] }))
    ),
  ]);

  // The same words for a note in Trash, a private one and one that never was.
  expect(asked.map(({ size }) => size)).toEqual([1, 1, 1]);
  expect(asked.map((each) => [...each][0]?.slice(0, 3))).toEqual([
    "409",
    "409",
    "403",
  ]);
  expect([...asked.flatMap((each) => [...each])].join("")).not.toContain(
    "copy"
  );
  // Until it has an editor, it changes nothing at all.
  await run(Effect.flip(move(atWork, shared, "trashed")));
  expect(await found(phone)).toMatchObject({ trash: ["velha"] });
});

it("tells an installed app from before that a trashed note is gone", async () => {
  const { phone } = await phoneOf("iara@example.com");
  const id = crypto.randomUUID();
  const old = {
    baseRevision: 0,
    body: "escrita antes",
    collection: null,
    hold: 0,
    operationId: operation(),
    title: "",
  };
  const path = `/api/notes/${id}`;
  const saved = await raw(phone, path, put(old));
  const { live } = await open(phone);

  await trash(phone, id);

  // It reads these two fields, and drops the note.
  await live.next();
  expect(JSON.parse(live.raw[1] ?? "")).toMatchObject({
    _tag: "NoteRemoved",
    id,
  });
  const { first } = await open(phone);
  expect(first.notes).toEqual([]);
  // A retry still gets its receipt. New text is refused in words it knows, and
  // it keeps the text. Nothing is created that it does not know of.
  expect(await raw(phone, path, put(old))).toBe(saved);
  const more = {
    ...old,
    baseRevision: 1,
    body: "mais",
    operationId: operation(),
  };
  expect(await raw(phone, path, put(more))).toBe(
    '409 {"_tag":"WriteRefused","reason":{"_tag":"NotFound"}}'
  );
  expect(await found(phone)).toEqual({ notes: [], trash: ["escrita antes"] });
});
