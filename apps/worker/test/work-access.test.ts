import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { LIVE_PATH } from "@pingo/domain";
import { afterEach, expect, it, vi } from "vitest";
import { hibernate, makeClient, ring } from "./client.ts";
import {
  askAtWork,
  DAY,
  enterAs,
  HOUR,
  letIn,
  ownerOf,
  PRIVATE,
  pass,
  phoneOf,
  run,
  statusOf,
  write,
} from "./work.ts";

const FIREFOX =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";

afterEach(() => {
  vi.useRealTimers();
  env.WORK_ACCESS_SINCE = "";
});

it("lets a work browser see one collection for as long as the phone says", async () => {
  const email = "ana@example.com";
  const { family, phone, work } = await phoneOf(email);
  const shared = await run(
    write(phone, { body: "ata da reunião", collection: work })
  );
  await run(write(phone, { body: `${PRIVATE} da Inbox` }));
  await run(write(phone, { body: `${PRIVATE} de casa`, collection: family }));
  const before = Date.now();

  const laptop = await letIn(phone, [work], 8);

  const status = await statusOf(laptop);
  if (status._tag !== "Restricted") {
    throw new Error(status._tag);
  }
  expect(status.expiresAt - before).toBeGreaterThanOrEqual(8 * HOUR);
  expect(status.expiresAt - before).toBeLessThan(8 * HOUR + 60_000);
  const live = await laptop.connect();
  expect(await live.next()).toEqual({
    _tag: "Snapshot",
    archive: [],
    arrivals: [],
    collections: [
      {
        color: "blue",
        icon: "briefcase",
        id: work,
        name: "Trabalho",
        sharedUntil: status.expiresAt,
      },
    ],
    notes: [expect.objectContaining({ body: "ata da reunião", id: shared })],
    pins: { notes: [] },
    requests: [],
  });
  expect(await run(laptop.api.browser.current())).toMatchObject({
    personal: false,
    restricted: true,
  });
  // The phone now says who can see each one, the last used first. The laptop
  // was not told that there is another.
  await letIn(phone, [work], 8, makeClient({ userAgent: FIREFOX }));
  const seen = await (await phone.connect()).next();
  expect(seen).toMatchObject({
    collections: [
      {
        id: work,
        seenBy: [
          { name: "Firefox", system: "Windows" },
          { name: null, system: null },
        ],
        sharedUntil: expect.any(Number),
      },
      { id: family, sharedUntil: null },
    ],
  });
});

it("shows changes live and takes a note away once it leaves the collection", async () => {
  const email = "eva@example.com";
  const { family, phone, work } = await phoneOf(email);
  const laptop = await letIn(phone, [work]);
  const live = await laptop.connect();
  expect(await live.next()).toMatchObject({ notes: [] });

  // It starts private and only reaches the work browser when it is moved there.
  const id = await run(write(phone, { body: `${PRIVATE} ainda` }));
  await run(
    write(phone, { baseRevision: 1, body: "para todos", collection: work }, id)
  );
  expect(await live.next()).toMatchObject({
    _tag: "NoteWritten",
    note: { body: "para todos", id },
  });

  await run(
    write(
      phone,
      { baseRevision: 2, body: `${PRIVATE} de novo`, collection: null },
      id
    )
  );
  expect(await live.next()).toEqual({ _tag: "NoteRemoved", id });
  await run(
    write(phone, { baseRevision: 3, body: PRIVATE, collection: family }, id)
  );
  await run(
    phone.api.collections.create({
      params: { id: crypto.randomUUID() },
      payload: { color: "olive", icon: "book", name: `${PRIVATE} novo` },
    })
  );
  await run(write(phone, { body: "último", collection: work }));

  // Not even a repeated event tells that something happened out of its sight.
  expect(await live.next()).toMatchObject({
    _tag: "NoteWritten",
    note: { body: "último" },
  });
  expect(live.raw.join("")).not.toContain(PRIVATE);
});

it("does not tell a work browser that anything happened out of its sight", async () => {
  const email = "nara@example.com";
  const { family, phone, work } = await phoneOf(email);
  const owner = await ownerOf(phone);
  const both = await letIn(phone, [work, family]);
  const id = await run(write(phone, { body: "comum", collection: family }));
  const laptop = await letIn(phone, [work]);
  const live = await laptop.connect();
  const wide = await both.connect();
  await Promise.all([live.next(), wide.next()]);
  const personal = await phone.connect();
  await personal.next();

  await run(
    phone.api.collections.create({
      params: { id: crypto.randomUUID() },
      payload: { color: "olive", icon: "book", name: `${PRIVATE} novo` },
    })
  );
  // Another browser gets in, loses its access by the clock or the phone.
  const other = await letIn(phone, [work], 8);
  const ended = await letIn(phone, [work]);
  const list = await run(phone.api.browsers.list());
  await run(phone.api.browsers.end({ params: { id: list[0]?.id ?? "" } }));
  expect(await statusOf(ended)).toEqual({ _tag: "Ended" });
  await enterAs(email);
  // It keeps seeing this one, so the end of the hold is news only elsewhere.
  await run(
    write(
      phone,
      { baseRevision: 1, body: "v2", collection: work, hold: 5000 },
      id
    )
  );
  expect(await wide.next()).toMatchObject({ note: { body: "v2" } });
  pass(8 * HOUR + 60_000);
  await ring(owner);
  expect(await statusOf(other)).toEqual({ _tag: "AccessExpired" });

  await run(write(phone, { body: "marca", collection: work }));
  expect(await live.next()).toMatchObject({ note: { body: "v2" } });
  expect(await live.next()).toMatchObject({ note: { body: "marca" } });
  expect(await wide.next()).toMatchObject({ note: { body: "marca" } });
  // The phone hears of all of it.
  const heard: string[] = [];
  while (heard.at(-1) !== "NoteWritten marca") {
    // biome-ignore lint/performance/noAwaitInLoops: events come in order.
    const event = await personal.next();
    heard.push(
      event._tag === "NoteWritten"
        ? `NoteWritten ${event.note.body}`
        : event._tag
    );
  }
  expect(heard).toContain("CollectionsChanged");
  expect(heard).toContain("ArrivalsChanged");
});

it("stops everything when the time is over, on open connections too", async () => {
  const email = "gil@example.com";
  const { phone, work } = await phoneOf(email);
  await run(write(phone, { body: "ata", collection: work }));
  const laptop = await letIn(phone, [work], 8);
  const owner = await ownerOf(phone);
  const live = await laptop.connect();
  await live.next();
  await hibernate(owner);
  // Asking again does not extend it.
  await askAtWork(laptop);

  pass(8 * HOUR + 60_000);
  await run(write(phone, { body: "tarde demais", collection: work }));
  expect(
    (await laptop.fetch(LIVE_PATH, { headers: { upgrade: "websocket" } }))
      .status
  ).toBe(403);
  expect(await statusOf(laptop)).toEqual({ _tag: "AccessExpired" });
  expect(await ring(owner)).toBe(true);

  expect(await live.closed).toBe(4401);
  expect(live.raw.join("")).not.toContain("tarde demais");
  expect(await (await phone.connect()).next()).toMatchObject({
    collections: [{ id: work, sharedUntil: null }, {}],
  });
  // It may ask again, which needs another approval.
  await askAtWork(laptop);
  await expect(laptop.connect()).rejects.toThrow("HTTP 403");
});

it("lists a work browser on the phone, which can end its access", async () => {
  const email = "helena@example.com";
  const { phone, work } = await phoneOf(email);
  await run(write(phone, { body: "ata", collection: work }));
  const laptop = await letIn(phone, [work]);
  const live = await laptop.connect();
  await live.next();

  const list = await run(phone.api.browsers.list());

  const listed = list.find(({ current }) => !current);
  expect(listed).toMatchObject({
    access: { _tag: "Restricted", collections: [work] },
    connected: true,
  });
  await hibernate(await ownerOf(phone));
  await run(phone.api.browsers.end({ params: { id: listed?.id ?? "" } }));
  expect(await live.closed).toBe(4401);
  expect(await statusOf(laptop)).toEqual({ _tag: "Ended" });
  await expect(laptop.connect()).rejects.toThrow("HTTP 403");
  expect(await run(phone.api.browsers.list())).toHaveLength(1);
});

it("ends work access when the owner ends all others", async () => {
  const { phone, work } = await phoneOf("ivo@example.com");
  const laptop = await letIn(phone, [work]);
  const live = await laptop.connect();
  await live.next();

  await run(phone.api.browsers.endOthers());

  expect(await live.closed).toBe(4401);
  expect(await statusOf(laptop)).toEqual({ _tag: "Ended" });
  // Another approval brings it back, as what it is then given.
  await letIn(phone, [work], 8, laptop);
  expect(await statusOf(laptop)).toMatchObject({ _tag: "Restricted" });
});

it("keeps work access for all the time it was given, without a login", async () => {
  const { phone, work } = await phoneOf("lia@example.com");
  const laptop = await letIn(phone, [work], 2160);
  const status = await statusOf(laptop);

  pass(89 * DAY);
  await enterAs("lia@example.com", phone);

  expect(await statusOf(laptop)).toEqual(status);
  // Nor does connecting again extend or widen it.
  expect(await (await laptop.connect()).next()).toMatchObject({
    collections: [
      {
        id: work,
        sharedUntil: status._tag === "Restricted" && status.expiresAt,
      },
    ],
  });
  // A link on another site comes without what tells this browser.
  expect((await laptop.follow("/api/browser")).status).toBe(401);
  expect(await statusOf(laptop)).toEqual(status);

  pass(DAY + 1000);
  expect(await statusOf(laptop)).toEqual({ _tag: "AccessExpired" });
});

it("ends every work access of everyone from before a date the operator sets", async () => {
  const olga = await phoneOf("olga@example.com");
  const pedro = await phoneOf("pedro@example.com");
  const first = await letIn(olga.phone, [olga.work]);
  const second = await letIn(pedro.phone, [pedro.work]);
  const live = await first.connect();
  await live.next();
  await hibernate(await ownerOf(pedro.phone));
  pass(HOUR);

  env.WORK_ACCESS_SINCE = new Date().toISOString();

  for (const client of [first, second]) {
    // biome-ignore lint/performance/noAwaitInLoops: two people.
    expect(await statusOf(client)).toEqual({ _tag: "AccessExpired" });
    await expect(client.connect()).rejects.toThrow("HTTP 403");
  }
  await run(write(olga.phone, { body: "nova", collection: olga.work }));
  expect(live.raw).toHaveLength(1);
  // The person's own devices go on, and let the computer in again.
  expect(await run(olga.phone.api.browsers.list())).toHaveLength(1);
  await letIn(olga.phone, [olga.work], 8, first);
  expect(await (await first.connect()).next()).toMatchObject({
    notes: [{ body: "nova" }],
  });
});

it("gives up its access when it signs out", async () => {
  const { phone, work } = await phoneOf("mia@example.com");
  const laptop = await letIn(phone, [work]);
  const live = await laptop.connect();
  await live.next();

  await run(laptop.login.end());

  expect(await live.closed).toBe(4401);
  expect((await laptop.fetch("/api/browser")).status).toBe(401);
  expect(await run(phone.api.browsers.list())).toHaveLength(1);
});

it("shares more collections at once than one query takes values", async () => {
  const { phone, work } = await phoneOf("nina@example.com");
  const others = Array.from({ length: 200 }, () => crypto.randomUUID());
  await runInDurableObject(
    exports.OwnerObject.getByName(await ownerOf(phone)),
    (_, { storage }) => {
      storage.sql.exec(
        `INSERT INTO collections (id, name, icon, symbol, color, created_at)
          SELECT value, 'Cliente', 'briefcase', NULL, 'blue', 0
          FROM json_each(?)`,
        JSON.stringify(others)
      );
    }
  );

  const live = await (await letIn(phone, [work, ...others])).connect();
  const first = await live.next();

  const seen = first._tag === "Snapshot" ? first.collections : [];
  expect(seen.map(({ id }) => id).sort()).toEqual([work, ...others].sort());
});
