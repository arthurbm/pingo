import { env } from "cloudflare:workers";
import { LIVE_PATH } from "@pingo/domain";
import { afterEach, expect, it, vi } from "vitest";
import { makeClient } from "./client.ts";
import type { Client } from "./work.ts";
import {
  askAtWork,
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

const MINUTE = 60 * 1000;
const ID = /^[\w-]{22}$/u;
const CODE = /^\d{8}$/u;
const NUMBER = /^\d{2}$/u;
const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

afterEach(() => {
  vi.useRealTimers();
});

const approve = (
  client: Client,
  id: string,
  collections: readonly [string, ...string[]]
) =>
  client.api.browsers.approve({
    params: { id },
    payload: { collections, hours: 720 },
  });
const request = (client: Client, id: string) =>
  client.api.browsers.request({ params: { id } });

it("gives access to the browser that asked once a phone answers its request", async () => {
  const { phone, work } = await phoneOf("ana@example.com");
  await run(write(phone, { body: "ata", collection: work }));
  const laptop = makeClient({ userAgent: WINDOWS });
  expect(await run(laptop.work.current())).toEqual({ _tag: "None" });

  const asked = await askAtWork(laptop);

  expect(asked).toEqual({
    _tag: "Waiting",
    code: expect.stringMatching(CODE),
    expiresAt: expect.any(Number),
    id: expect.stringMatching(ID),
    number: expect.stringMatching(NUMBER),
  });
  // A reload or a second window shows the same one.
  expect(await run(laptop.work.ask())).toEqual(asked);
  expect(await run(laptop.work.current())).toEqual(asked);
  const seen = {
    browser: { name: "Chrome", system: "Windows" },
    expiresAt: asked.expiresAt,
    id: asked.id,
    number: asked.number,
  };
  expect(await run(request(phone, asked.id))).toEqual(seen);
  expect(
    await run(phone.api.browsers.findRequest({ payload: { code: asked.code } }))
  ).toEqual(seen);

  await run(approve(phone, asked.id, [work]));

  expect(await run(laptop.work.current())).toEqual({ _tag: "Approved" });
  expect(await run(laptop.api.browser.current())).toMatchObject({
    owner: await ownerOf(phone),
    personal: false,
    restricted: true,
    status: { _tag: "Restricted" },
  });
  expect(await (await laptop.connect()).next()).toMatchObject({
    collections: [{ id: work }],
    notes: [{ body: "ata" }],
  });
});

it("works once, whatever is done with a photo of the code", async () => {
  const { phone, work } = await phoneOf("bia@example.com");
  const laptop = makeClient();
  const { code, id } = await askAtWork(laptop);
  const thief = makeClient();
  await askAtWork(thief);

  await run(approve(phone, id, [work]));

  // Replaying it, on the phone or anywhere else, gives nothing more.
  expect(await failure(approve(phone, id, [work]))).toBe("RequestGone");
  expect(await failure(request(phone, id))).toBe("RequestGone");
  expect(
    await failure(phone.api.browsers.findRequest({ payload: { code } }))
  ).toBe("RequestGone");
  // Only the browser that asked is in, not one that knows the code.
  expect(await run(thief.work.current())).toMatchObject({ _tag: "Waiting" });
  expect(await failure(thief.api.browser.current())).toBe("Unauthenticated");
  await expect(thief.connect()).rejects.toThrow("HTTP 401");
  const nobody = makeClient();
  expect(await run(nobody.work.current())).toEqual({ _tag: "None" });
  expect(await raw(nobody, `/api/work/request?id=${id}`)).toContain("None");
  expect((await nobody.fetch(`/api/browsers/requests/${id}`)).status).toBe(401);
  expect(await run(phone.api.browsers.list())).toHaveLength(2);
});

it("expires after ten minutes, and another request can follow", async () => {
  const { phone, work } = await phoneOf("caio@example.com");
  const laptop = makeClient();
  const { id } = await askAtWork(laptop);
  pass(9 * MINUTE);
  await run(request(phone, id));

  pass(MINUTE + 1000);

  expect(await run(laptop.work.current())).toEqual({ _tag: "Expired" });
  expect(await failure(request(phone, id))).toBe("RequestGone");
  expect(await failure(approve(phone, id, [work]))).toBe("RequestGone");
  expect(await failure(laptop.api.browser.current())).toBe("Unauthenticated");
  const again = await askAtWork(laptop);
  expect(again.id).not.toBe(id);
  await run(approve(phone, again.id, [work]));
  expect(await statusOf(laptop)).toMatchObject({ _tag: "Restricted" });
});

it("tells the work browser when the phone says no", async () => {
  const { phone, work } = await phoneOf("davi@example.com");
  const laptop = makeClient();
  const { id } = await askAtWork(laptop);

  await run(phone.api.browsers.refuse({ params: { id } }));

  expect(await run(laptop.work.current())).toEqual({ _tag: "Refused" });
  expect(await failure(approve(phone, id, [work]))).toBe("RequestGone");
  expect((await askAtWork(laptop)).id).not.toBe(id);
});

it("stops looking codes up after ten tries of one person", async () => {
  const { phone } = await phoneOf("eva@example.com");
  const { code } = await askAtWork(makeClient());
  const wrong = code === "00000000" ? "00000001" : "00000000";
  const find = (client: Client, typed: string) =>
    client.api.browsers.findRequest({ payload: { code: typed } });

  const tries: string[] = [];
  for (let count = 0; count < 11; count += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: the order decides which one is refused.
    tries.push(await failure(find(phone, wrong)));
  }

  expect(tries).toEqual([
    ...Array.from({ length: 10 }, () => "RequestGone"),
    "TooManyAttempts",
  ]);
  // Not even the right one, and not from another browser of theirs either.
  const tablet = await enterAs("eva@example.com");
  expect(await failure(find(tablet, code))).toBe("TooManyAttempts");
  pass(10 * MINUTE + 1000);
  const { code: next } = await askAtWork(makeClient());
  await run(find(phone, next));
});

it("limits how many requests one address makes", async () => {
  const ask = async (address: string) =>
    (
      await makeClient().fetch("/api/work/request", {
        headers: { "cf-connecting-ip": address },
        method: "POST",
      })
    ).status;
  expect(await ask("198.51.100.7")).toBe(200);
  await env.IDENTITY.prepare("UPDATE attempt SET count = ?1")
    .bind(env.LIMITS.address.workRequests.most)
    .run();

  expect(await ask("198.51.100.7")).toBe(429);
  expect(await ask("198.51.100.8")).toBe(200);
});

it("gives only what the person who answers has, and to one of them", async () => {
  const { phone, work } = await phoneOf("fred@example.com");
  await run(write(phone, { body: `${PRIVATE} do Fred`, collection: work }));
  const { phone: other, work: theirs } = await phoneOf("gabi@example.com");
  await run(write(other, { body: "da Gabi", collection: theirs }));
  const laptop = makeClient();
  const { id } = await askAtWork(laptop);

  // A choice that is not theirs gives nothing, and holds the request for them.
  expect(await failure(approve(other, id, [work]))).toBe("AccessNotAllowed");
  expect(await run(laptop.work.current())).toMatchObject({ _tag: "Waiting" });
  await run(approve(other, id, [theirs]));

  expect(await failure(approve(phone, id, [work]))).toBe("RequestGone");
  expect(await statusOf(laptop)).toMatchObject({ _tag: "Restricted" });
  const live = await laptop.connect();
  expect(await live.next()).toMatchObject({ notes: [{ body: "da Gabi" }] });
  expect(live.raw.join("")).not.toContain(PRIVATE);
  expect(await run(phone.api.browsers.list())).toHaveLength(1);

  // Two people at once: one of them gives access, and only theirs.
  const second = makeClient();
  const { id: contested } = await askAtWork(second);
  const outcomes = await Promise.all(
    [
      phone.api.browsers.approve({
        params: { id: contested },
        payload: { collections: [work], hours: 8 },
      }),
      other.api.browsers.approve({
        params: { id: contested },
        payload: { collections: [theirs], hours: 8 },
      }),
    ].map((attempt) => failure(attempt).catch(() => "approved"))
  );
  expect(outcomes.toSorted()).toEqual(["RequestGone", "approved"]);
});

it("tells a work browser nothing before it is approved", async () => {
  const { phone, work } = await phoneOf("hugo@example.com");
  const id = await run(write(phone, { body: PRIVATE, collection: work }));
  const laptop = makeClient();
  const asked = await askAtWork(laptop);
  // The phone has it open, which is nothing to tell either.
  await run(request(phone, asked.id));

  const answers = [
    await raw(laptop, "/api/work/request"),
    await raw(laptop, "/api/browser"),
    await raw(laptop, "/api/browser/entry", { method: "POST" }),
    await raw(laptop, LIVE_PATH, { headers: { upgrade: "websocket" } }),
    await raw(laptop, "/api/browsers"),
    await raw(laptop, `/api/browsers/requests/${asked.id}`),
    await raw(laptop, `/api/browsers/requests/${asked.id}/approval`, {
      ...put({ collections: [work], hours: 8 }),
      method: "POST",
    }),
    await raw(laptop, `/api/notes/${id}`, put({})),
  ];

  expect(answers[0]).toBe(`200 ${JSON.stringify(asked)}`);
  expect(answers.slice(1)).toEqual(
    answers.slice(1).map(() => '401 {"_tag":"Unauthenticated"}')
  );
  const said = JSON.stringify(asked);
  const owner = await ownerOf(phone);
  for (const secret of [work, id, owner, "hugo", "Trabalho"]) {
    expect(said).not.toContain(secret);
  }
});

it("never makes a work browser a personal one", async () => {
  const { family, phone, work } = await phoneOf("iara@example.com");
  await run(write(phone, { body: PRIVATE, collection: family }));
  const laptop = await letIn(phone, [work]);
  const { id } = await askAtWork(makeClient());

  expect(await failure(laptop.api.browser.enter())).toBe("Unapproved");
  expect(await failure(laptop.api.browsers.list())).toBe("Unapproved");
  expect(await failure(laptop.api.browsers.endOthers())).toBe("Unapproved");
  expect(
    await failure(
      laptop.api.browsers.seeArrivals({ payload: { until: Date.now() } })
    )
  ).toBe("Unapproved");
  // Nor may it let anyone in, or widen what it has.
  expect(await failure(request(laptop, id))).toBe("Unapproved");
  expect(await failure(approve(laptop, id, [family]))).toBe("Unapproved");
  expect(await failure(laptop.api.browsers.refuse({ params: { id } }))).toBe(
    "Unapproved"
  );

  expect(await statusOf(laptop)).toMatchObject({ _tag: "Restricted" });
  expect(await run(laptop.login.current())).toBeNull();
  expect(await run(phone.api.browsers.list())).toHaveLength(2);
});

it("only lets a person who entered answer a request", async () => {
  await signedIn("lia@example.com");
  const { id } = await askAtWork(makeClient());
  const visitor = makeClient();
  await visitor.signIn("lia@example.com");
  expect(await statusOf(visitor)).toEqual({ _tag: "New" });

  expect(await failure(request(visitor, id))).toBe("Unapproved");
  expect(await failure(approve(visitor, id, [crypto.randomUUID()]))).toBe(
    "Unapproved"
  );
});

it("brings a signed-out phone back to the request it scanned", async () => {
  const phone = await signedIn("mara@example.com");
  const { id } = await askAtWork(makeClient());
  await run(phone.login.end());

  expect(await phone.signIn("mara@example.com", {}, id)).toBe(`/allow/${id}`);
  expect(
    await makeClient().signIn("nina@example.com", { emailVerified: false }, id)
  ).toMatch(
    new RegExp(`^/sign-in\\?request=${id}&error=email_not_verified`, "u")
  );
  // Only the ID of a request can choose where Google sends anyone.
  const answer = await phone.fetch("/api/auth/sign-in/social", {
    body: JSON.stringify({ request: "../../evil.example/aaaa" }),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  expect(answer.status).toBe(200);
  const { results } = await env.IDENTITY.prepare(
    "SELECT value FROM verification"
  ).all();
  expect(JSON.stringify(results)).not.toContain("evil");
});
