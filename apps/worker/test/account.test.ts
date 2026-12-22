import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { OWNER_HEADER } from "@pingo/domain";
import { afterEach, expect, it, vi } from "vitest";
import { hibernate, ring } from "./client.ts";
import type { Client } from "./work.ts";
import {
  DAY,
  enterAs,
  failure,
  letIn,
  ownerOf,
  PRIVATE,
  pass,
  phoneOf,
  put,
  raw,
  run,
  signedIn,
  statusOf,
  write,
} from "./work.ts";

afterEach(() => {
  vi.useRealTimers();
});

const SIGNED_OUT = /^401/u;
const NOT_FOUND = /^409.*NotFound/u;
const DELETED = { _tag: "Ended", accountDeleted: true };
const deleteAccount = (client: Client) => run(client.api.account.delete());

/** Everything D1 still holds that names this owner. */
const rowsOf = async (owner: string) => {
  const answers = await env.IDENTITY.batch(
    [
      "SELECT id FROM user WHERE id = ?1",
      "SELECT id FROM account WHERE userId = ?1",
      "SELECT id FROM session WHERE userId = ?1",
      "SELECT id FROM work_request WHERE owner = ?1",
      "SELECT session FROM browser_owner WHERE owner = ?1 AND NOT account_ended",
    ].map((query) => env.IDENTITY.prepare(query).bind(owner))
  );
  return answers.flatMap(({ results }) => results);
};
/** The tables an owner's object still has. */
const tablesOf = (owner: string) =>
  runInDurableObject(exports.OwnerObject.getByName(owner), (_, state) =>
    state.storage.sql
      .exec(
        "SELECT name FROM sqlite_master WHERE name NOT LIKE '\\_cf%' ESCAPE '\\'"
      )
      .toArray()
      .map(({ name }) => name)
  );
const noteFor = (owner: string) => ({
  ...put({
    baseRevision: 0,
    body: "do bolso",
    operationId: crypto.randomUUID(),
    title: "",
  }),
  headers: { "content-type": "application/json", [OWNER_HEADER]: owner },
});
const newNote = () => `/api/notes/${crypto.randomUUID()}`;

it("keeps two strangers out of each other's data", async () => {
  const { phone: ana } = await phoneOf("ana@example.com");
  const secret = await run(write(ana, { body: `${PRIVATE} da Ana` }));
  const bia = await signedIn("bia@example.com");
  const live = await bia.connect();
  await live.next();

  await run(write(ana, { body: `${PRIVATE} novo` }));
  const answers = await Promise.all([
    raw(bia, "/api/browser"),
    raw(bia, "/api/browsers"),
    raw(bia, "/api/live", { headers: { upgrade: "websocket" } }),
    raw(bia, newNote(), noteFor(await ownerOf(ana))),
    raw(
      bia,
      `/api/notes/${secret}`,
      put({
        baseRevision: 1,
        body: "da Bia",
        operationId: crypto.randomUUID(),
        title: "",
      })
    ),
  ]);

  expect(answers.join()).not.toContain(PRIVATE);
  expect(answers[3]).toMatch(SIGNED_OUT);
  expect(answers[4]).toMatch(NOT_FOUND);
  // A note of hers with the same name is another note.
  await run(write(bia, { body: "da Bia" }, secret));
  expect(live.raw.join()).not.toContain(PRIVATE);
  const opened = await (await ana.connect()).next();
  expect(JSON.stringify(opened)).toContain(`${PRIVATE} da Ana`);
  expect(JSON.stringify(opened)).not.toContain("da Bia");
});

it("deletes an account with everything in it", async () => {
  const { phone, work } = await phoneOf("caio@example.com");
  const owner = await ownerOf(phone);
  await run(write(phone, { body: "ata", collection: work }));
  const tablet = await enterAs("caio@example.com");
  const laptop = await letIn(phone, [work]);
  const connections = await Promise.all(
    [phone, tablet, laptop].map((client) => client.connect())
  );

  await deleteAccount(phone);

  expect(await Promise.all(connections.map(({ closed }) => closed))).toEqual([
    4401, 4401, 4401,
  ]);
  for (const client of [phone, tablet, laptop]) {
    // biome-ignore lint/performance/noAwaitInLoops: one browser after another.
    expect(await statusOf(client)).toEqual(DELETED);
    expect(await raw(client, newNote(), noteFor(owner))).toMatch(SIGNED_OUT);
    expect(await failure(client.api.browser.enter())).toBe("Unauthenticated");
    await expect(client.connect()).rejects.toThrow("HTTP 401");
  }
  expect(await rowsOf(owner)).toEqual([]);
  expect(await tablesOf(owner)).toEqual([]);
});

it("starts empty when the same person comes back", async () => {
  const phone = await signedIn("davi@example.com");
  const before = await ownerOf(phone);
  await run(write(phone, { body: "de antes" }));
  const tablet = await enterAs("davi@example.com");
  await deleteAccount(phone);

  await enterAs("davi@example.com", phone);
  await enterAs("davi@example.com", tablet);

  expect(await ownerOf(phone)).not.toBe(before);
  expect(await ownerOf(tablet)).toBe(await ownerOf(phone));
  // What the tablet had not sent is of the account that is gone.
  expect(await raw(tablet, newNote(), noteFor(before))).toMatch(SIGNED_OUT);
  expect(await (await tablet.connect()).next()).toMatchObject({
    collections: [],
    notes: [],
  });
});

it("lets no work browser delete the account", async () => {
  const { phone, work } = await phoneOf("eva@example.com");
  const laptop = await letIn(phone, [work]);

  expect(await failure(laptop.api.account.delete())).toBe("Unapproved");

  expect(await statusOf(phone)).toMatchObject({ _tag: "Trusted" });
});

it("finishes a deletion that failed before the identity was gone", async () => {
  const phone = await signedIn("fabio@example.com");
  const owner = await ownerOf(phone);
  await env.IDENTITY.exec(
    "CREATE TRIGGER fail BEFORE DELETE ON user BEGIN SELECT RAISE(ABORT, 'down'); END"
  );

  // From here on nobody reaches the notes, whatever is still to erase.
  await deleteAccount(phone);
  await hibernate(owner);
  expect(await statusOf(phone)).toMatchObject({ _tag: "Ended" });
  expect(await raw(phone, newNote(), noteFor(owner))).toMatch(SIGNED_OUT);
  // Nor does a new sign-in, which still finds the old identity.
  await phone.signIn("fabio@example.com");
  expect(await failure(phone.api.browser.enter())).toBe("Unauthenticated");
  expect(await ring(owner)).toBe(true);
  expect(await ring(owner)).toBe(true);
  await env.IDENTITY.exec("DROP TRIGGER fail");
  await ring(owner);

  expect(await rowsOf(owner)).toEqual([]);
  expect(await tablesOf(owner)).toEqual([]);
  await enterAs("fabio@example.com", phone);
  expect(await ownerOf(phone)).not.toBe(owner);
});

it("finishes a deletion that failed before the notes were gone", async () => {
  const phone = await signedIn("gabi@example.com");
  const owner = await ownerOf(phone);
  await runInDurableObject(exports.OwnerObject.getByName(owner), (_, state) => {
    vi.spyOn(state.storage, "deleteAll").mockRejectedValueOnce(
      new Error("down")
    );
  });
  await deleteAccount(phone);
  expect(await rowsOf(owner)).toEqual([]);

  // Who comes back in between has a new account that the rest never touches.
  await enterAs("gabi@example.com", phone);
  const next = await ownerOf(phone);
  await run(write(phone, { body: "de agora" }));
  await hibernate(owner);
  await ring(owner);

  expect(await tablesOf(owner)).toEqual([]);
  expect(await ownerOf(phone)).toBe(next);
  expect(await (await phone.connect()).next()).toMatchObject({ notes: [{}] });
});

it("lets a work browser of a deleted account ask somebody else", async () => {
  const { phone, work } = await phoneOf("hugo@example.com");
  const laptop = await letIn(phone, [work]);
  await deleteAccount(phone);

  const other = await phoneOf("iris@example.com");
  await letIn(other.phone, [other.work], 8, laptop);

  expect(await statusOf(laptop)).toMatchObject({ _tag: "Restricted" });
  expect(await ownerOf(laptop)).toBe(await ownerOf(other.phone));
});

it("tells every browser of a deleted account, whoever used it before", async () => {
  const phone = await signedIn("joana@example.com");
  // One login here is over, and the other was only replaced by the next one.
  const tablet = await signedIn("karl@example.com");
  pass(31 * DAY);
  const laptop = await signedIn("lina@example.com");
  for (const client of [phone, tablet, laptop]) {
    // biome-ignore lint/performance/noAwaitInLoops: one browser after another.
    await enterAs("joana@example.com", client);
  }
  // This one is somebody else's by now.
  const shared = await enterAs("joana@example.com");
  pass(1000);
  await enterAs("mario@example.com", shared);

  await deleteAccount(phone);

  expect(await statusOf(tablet)).toEqual(DELETED);
  expect(await statusOf(laptop)).toEqual(DELETED);
  expect(await statusOf(shared)).toMatchObject({ _tag: "Trusted" });
  await run(shared.api.browsers.list());
  pass(31 * DAY);
  expect(await failure(shared.api.browser.current())).toBe("Unauthenticated");
});
