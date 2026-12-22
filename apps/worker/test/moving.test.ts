import type { D1Migration } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, expect, it, vi } from "vitest";
import { makeClient, rewind } from "./client.ts";
import type { Client } from "./work.ts";
import {
  askAtWork,
  DAY,
  enterAs,
  failure,
  HOUR,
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

const SAVED = /^200 \{"editedAt":\d+,"revision":1\}$/u;

/**
 * What was deployed before ADR 0009: an activated owner with a trusted phone, a
 * second personal browser that waits for approval, and work browsers that
 * signed in with an email PIN. Here that state meets the version of today.
 */

afterEach(() => {
  env.MAX_ACCOUNTS = "";
  vi.useRealTimers();
});

/** Makes the login a browser has now the one an email PIN gave it. */
const asPinLogin = async (client: Client, email: string) => {
  await client.signIn(email);
  await env.IDENTITY.prepare(
    "UPDATE session SET signInMethod = 'email-pin' WHERE browser IS NULL"
  ).run();
  await env.IDENTITY.prepare(
    "UPDATE session SET browser = 'x' WHERE browser IS NULL"
  ).run();
};

const before = async (email: string) => {
  const { family, phone, work } = await phoneOf(email);
  const owner = await ownerOf(phone);
  await run(write(phone, { body: "ata", collection: work }));
  await run(write(phone, { body: `${PRIVATE} de casa` }));
  const laptop = await letIn(phone, [work], 2160);
  await asPinLogin(laptop, email);
  const over = await letIn(phone, [work], 8);
  await asPinLogin(over, email);
  // Signed in by PIN and never let in.
  const stranger = makeClient();
  await askAtWork(stranger);
  await asPinLogin(stranger, email);
  const waiting = makeClient();
  await waiting.signIn(email);

  await rewind(owner, 6, [
    `INSERT INTO activation (id, activated_at, recovery_hash, recovery_salt,
      recovery_stored_at) VALUES (1, 1, 'hash', 'salt', 2)`,
    `INSERT INTO access_requests (browser, id, number, requested_at, expires_at)
      VALUES ('waiting', 'request', '42', 1, 9999999999999)`,
    `UPDATE grants SET expires_at = granted_at
      WHERE expires_at < granted_at + ${9 * HOUR}`,
  ]);
  await env.IDENTITY.batch(
    [
      "UPDATE session SET browser = NULL",
      "DELETE FROM browser_owner",
      "DELETE FROM work_request",
    ].map((statement) => env.IDENTITY.prepare(statement))
  );
  return { family, laptop, over, owner, phone, stranger, waiting, work };
};

it("keeps every access from before, and lets waiting browsers in", async () => {
  const { over, owner, phone, waiting } = await before("ana@example.com");
  const live = await phone.connect();
  const first = await live.next();

  // Nothing to do on the phone, and no news about browsers it knew.
  expect(first).toMatchObject({ arrivals: [], notes: [{}, {}] });
  expect(await run(phone.api.browser.current())).toMatchObject({
    owner,
    personal: true,
    status: { _tag: "Trusted" },
  });
  // Text that was not sent arrives as before.
  await run(write(phone, { body: "do bolso" }));

  expect(await statusOf(waiting)).toEqual({ _tag: "New" });
  await run(waiting.api.browser.enter());
  const opened = await (await waiting.connect()).next();
  expect(opened._tag === "Snapshot" && opened.notes).toHaveLength(3);
  expect(await statusOf(over)).toEqual({ _tag: "AccessExpired" });
  await enterAs("ana@example.com");
});

it("keeps work access from an email PIN until its own end", async () => {
  const { laptop, phone, work } = await before("bia@example.com");
  const status = await statusOf(laptop);
  expect(status).toMatchObject({ _tag: "Restricted" });
  expect(await (await laptop.connect()).next()).toMatchObject({
    collections: [{ id: work }],
    notes: [{ body: "ata" }],
  });

  // Longer than the login by PIN lasted.
  pass(60 * DAY);
  expect(await run(laptop.login.current())).toBeNull();
  expect(await statusOf(laptop)).toEqual(status);
  await enterAs("bia@example.com", phone);
  const list = await run(phone.api.browsers.list());
  const { id = "" } = list.find(({ current }) => !current) ?? {};
  await run(phone.api.browsers.end({ params: { id } }));
  expect(await statusOf(laptop)).toEqual({ _tag: "Ended" });
});

it("never makes a browser that used an email PIN personal", async () => {
  const { laptop, over, stranger } = await before("caio@example.com");

  for (const client of [laptop, over, stranger]) {
    // biome-ignore lint/performance/noAwaitInLoops: one browser after another.
    expect(await failure(client.api.browser.enter())).toBe("Unapproved");
    expect(await run(client.api.browser.current())).toMatchObject({
      personal: false,
      restricted: true,
    });
    expect(await failure(client.api.browsers.list())).toBe("Unapproved");
    // Nor does the old login alone, without what tells the browser apart.
    client.dropCredential();
    const path = "/api/browser/entry";
    expect(await raw(client, path, { method: "POST" })).toContain("Unapproved");
    expect(await statusOf(client)).toEqual({ _tag: "New" });
    await expect(client.connect()).rejects.toThrow("HTTP 403");
  }
});

it("lets a work browser from before ask again with a QR code", async () => {
  const { over, phone, work } = await before("davi@example.com");

  await letIn(phone, [work], 8, over);

  expect(await statusOf(over)).toMatchObject({ _tag: "Restricted" });
});

it("keeps an invited person and every note once anyone can sign in", async () => {
  // What production holds: an invitation that was used, notes in and out of
  // Collections, and an object and an identity from before ADR 0010.
  const { phone, work } = await phoneOf("gabi@example.com");
  const owner = await ownerOf(phone);
  const texts = Array.from({ length: 30 }, (_, index) => `nota ${index} ção`);
  for (const [index, body] of texts.entries()) {
    // biome-ignore lint/performance/noAwaitInLoops: they keep their order.
    await run(write(phone, { body, collection: index % 2 ? work : null }));
  }
  const read = async (client: Client) => {
    const first = await (await client.connect()).next();
    return first._tag === "Snapshot"
      ? { collections: first.collections, notes: first.notes }
      : undefined;
  };
  const kept = await read(phone);
  await rewind(owner, 7);
  await env.IDENTITY.batch(
    [
      `INSERT INTO invitation (email, subject, invited_at)
        SELECT 'gabi@example.com', accountId, 1 FROM account
          JOIN user ON user.id = userId WHERE email = 'gabi@example.com'`,
      "ALTER TABLE browser_owner DROP COLUMN account_ended",
      `INSERT INTO rateLimit (id, key, count, lastRequest)
        VALUES ('1', '192.0.2.1|/sign-in/social', 1, 1)`,
    ].map((statement) => env.IDENTITY.prepare(statement))
  );
  const migrations = (env as unknown as { MIGRATIONS: D1Migration[] })
    .MIGRATIONS;
  await env.IDENTITY.batch(
    (migrations.at(-1)?.queries ?? []).map((query) =>
      env.IDENTITY.prepare(query)
    )
  );
  env.MAX_ACCOUNTS = "1";

  expect(await statusOf(phone)).toMatchObject({ _tag: "Trusted" });
  expect(await read(phone)).toEqual(kept);
  const next = await enterAs("gabi@example.com");
  expect(await ownerOf(next)).toBe(owner);
  expect(await read(next)).toEqual(kept);
  expect(kept?.notes.map(({ body }) => body).toSorted()).toEqual(
    texts.toSorted()
  );
  await run(write(phone, { body: "e a vida segue" }));
  // The addresses of whoever tried to sign in are kept no more.
  const limits = await env.IDENTITY.prepare("SELECT 1 FROM rateLimit").all();
  expect(limits.results).toEqual([]);
});

it("still answers an installed app from before", async () => {
  const phone = await signedIn("eva@example.com");
  const owner = await ownerOf(phone);
  await enterAs("eva@example.com");

  // Literally what that app needs to start, to connect and to send its text.
  expect(await raw(phone, "/api/browser")).toBe(
    `200 {"owner":"${owner}","personal":true,"restricted":false,"status":{"_tag":"Trusted","recoveryCodeStored":true}}`
  );
  const saved = await raw(
    phone,
    `/api/notes/${crypto.randomUUID()}`,
    put({
      baseRevision: 0,
      body: "escrita na versão antiga",
      collection: null,
      hold: 5000,
      operationId: crypto.randomUUID(),
      title: "",
    })
  );
  expect(saved).toMatch(SAVED);
  const live = await phone.connect();
  await live.next();
  expect(JSON.parse(live.raw[0] ?? "")).toMatchObject({
    _tag: "Snapshot",
    collections: [],
    notes: [{ body: "escrita na versão antiga" }],
    requests: [],
  });
  // What is gone says so, and the app offers to try again until it updates.
  const gone = await Promise.all([
    raw(phone, "/api/browser/activation", { method: "POST" }),
    raw(phone, "/api/browser/request", { method: "POST" }),
    raw(phone, "/api/browser/recovery", { method: "POST" }),
    raw(phone, "/api/browser/waiting", { headers: { upgrade: "websocket" } }),
    raw(phone, "/api/auth/sign-in/email-otp", { method: "POST" }),
  ]);
  expect(gone.map((answer) => answer.slice(0, 3))).toEqual(
    gone.map(() => "404")
  );
});
