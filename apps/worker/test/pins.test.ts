import { runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import type { LifecycleState, PinPlace } from "@pingo/domain";
import { expect, it } from "vitest";
import type { LiveConnection } from "./client.ts";
import type { Client } from "./work.ts";
import {
  enterAs,
  failure,
  letIn,
  ownerOf,
  phoneOf,
  put,
  raw,
  run,
  write,
} from "./work.ts";

const pin = (client: Client, id: string, place: Partial<PinPlace> = {}) =>
  client.api.notes.pin({
    params: { id },
    payload: { after: null, before: null, ...place },
  });
const move = (client: Client, id: string, state: LifecycleState) =>
  run(
    client.api.notes.changeState({
      params: { id },
      payload: { operationId: crypto.randomUUID(), state },
    })
  );
const open = async (client: Client) => {
  const live = await client.connect();
  const first = await live.next();
  if (first._tag !== "Snapshot") {
    throw new Error(first._tag);
  }
  return { first, live };
};
const pinsIn = async (live: LiveConnection) => {
  const event = await live.next();
  return event._tag === "CollectionsChanged" ? event.pins : event._tag;
};
const orderOf = async (client: Client) => {
  const { first, live } = await open(client);
  live.close();
  return first.pins;
};
/** Notes in a **Collection**, or in the **Inbox**, pinned in this order. */
const pinned = async (
  phone: Client,
  collections: readonly (string | null)[]
) => {
  const ids: string[] = [];
  for (const collection of collections) {
    // biome-ignore lint/performance/noAwaitInLoops: the order matters.
    const id = await run(write(phone, { body: `n${ids.length}`, collection }));
    await run(pin(phone, id, { after: ids.at(-1) ?? null }));
    ids.push(id);
  }
  return ids as [string, string, string];
};

it("keeps one order, the same everywhere, when two devices move pins at once", async () => {
  const { phone } = await phoneOf("ana@example.com");
  const laptop = await enterAs("ana@example.com");
  const [a, b, c] = await pinned(phone, [null, null, null]);
  const { first, live } = await open(laptop);
  expect(first.pins).toEqual({ notes: [a, b, c], revision: 3 });

  // Both saw a, b, c. One takes c to the top, the other puts b after c.
  const [one, two] = await Promise.all([
    run(pin(phone, c, { after: null, before: a })),
    run(pin(laptop, b, { after: c })),
  ]);

  const last = [one, two].find(({ revision }) => revision === 5);
  expect(last?.notes).toHaveLength(3);
  expect(last?.notes[0]).toBe(c);
  expect(await orderOf(phone)).toEqual(last);
  await live.next();
  expect(await pinsIn(live)).toEqual(last);

  // Its neighbour is not pinned any more, so the other one says where.
  await run(phone.api.notes.unpin({ params: { id: a } }));
  const moved = await run(pin(laptop, c, { after: a, before: b }));
  expect(moved).toEqual({ notes: [c, b], revision: 6 });
});

it("unpins what is archived or thrown away, for good", async () => {
  const { phone } = await phoneOf("bia@example.com");
  const [a, b, c] = await pinned(phone, [null, null, null]);

  await move(phone, a, "archived");
  await move(phone, b, "trashed");
  await move(phone, a, "active");
  await move(phone, b, "active");

  expect((await orderOf(phone))?.notes).toEqual([c]);
  await move(phone, b, "archived");
  expect(await failure(pin(phone, b))).toBe("WriteRefused");
});

it("shows work the order of what it sees, and nothing of the others", async () => {
  const { phone, work } = await phoneOf("caio@example.com");
  const [a, hidden, b] = await pinned(phone, [work, null, work]);
  const atWork = await letIn(phone, [work]);
  const { first, live } = await open(atWork);
  expect(first.pins).toEqual({ notes: [a, b] });

  await run(pin(phone, hidden));
  await run(pin(phone, hidden, { after: b }));
  await run(pin(phone, b));
  expect(await pinsIn(live)).toEqual({ notes: [b, a] });

  // A pinned note that gets there comes with its place.
  await run(
    write(phone, { baseRevision: 1, body: "chegou", collection: work }, hidden)
  );
  expect(await live.next()).toMatchObject({ note: { id: hidden } });
  expect(await pinsIn(live)).toEqual({ notes: [b, a, hidden] });

  const answers = await Promise.all(
    [a, crypto.randomUUID()].flatMap((id) => [
      raw(atWork, `/api/pins/${id}`, put({ after: null, before: null })),
      raw(atWork, `/api/pins/${id}`, { method: "DELETE" }),
    ])
  );
  expect(new Set(answers)).toEqual(new Set(['403 {"_tag":"Unapproved"}']));
  // It may archive one, and that takes the pin along.
  await move(atWork, a, "archived");
  expect((await orderOf(phone))?.notes).toEqual([b, hidden]);
});

it("goes on with more pins than one query takes values", async () => {
  const { phone } = await phoneOf("zeca@example.com");
  const [id] = await pinned(phone, [null]);
  const others = Array.from({ length: 200 }, () => crypto.randomUUID());
  await runInDurableObject(
    exports.OwnerObject.getByName(await ownerOf(phone)),
    (_, { storage }) => {
      storage.sql.exec(
        "UPDATE pins SET notes = ?",
        JSON.stringify([...others, id])
      );
    }
  );

  expect((await orderOf(phone))?.notes).toEqual([id]);
  await run(write(phone, { body: "mais uma" }));
});
