import type { AccessChoice, NoteWrite } from "@pingo/domain";
import { LIVE_PATH, WAITING_PATH } from "@pingo/domain";
import { Effect } from "effect";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hibernate, invite, mailbox, makeClient, ring } from "./client.ts";

const run = Effect.runPromise;
/** Runs what must fail, and returns the tag of its error. */
const failure = <A, E extends { readonly _tag: string }>(
  effect: Effect.Effect<A, E>
) => run(Effect.map(Effect.flip(effect), ({ _tag }) => _tag));
type Client = ReturnType<typeof makeClient>;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** What no work browser may ever receive, in any answer or event. */
const PRIVATE = "segredo";

const mail = mailbox();
beforeEach(() => mail.empty());
afterEach(() => {
  vi.useRealTimers();
});
const pass = (millis: number) =>
  vi.useFakeTimers({ now: Date.now() + millis, toFake: ["Date"] });

const statusOf = (client: Client) =>
  run(Effect.map(client.api.browser.current(), ({ status }) => status));

const write = (client: Client, change: Partial<NoteWrite>, id = "") => {
  const params = { id: id || crypto.randomUUID() };
  return Effect.as(
    client.api.notes.write({
      params,
      payload: {
        baseRevision: 0,
        body: "",
        operationId: crypto.randomUUID(),
        title: "",
        ...change,
      },
    }),
    params.id
  );
};

/** A phone with a shared-to-be and a private **Collection**. */
const phoneOf = async (email: string) => {
  await invite(email);
  const phone = makeClient();
  await phone.signIn(email);
  const { recoveryCode } = await run(phone.api.browser.activate());
  await run(
    phone.api.browser.confirmRecoveryCode({ payload: { recoveryCode } })
  );
  const work = crypto.randomUUID();
  const family = crypto.randomUUID();
  for (const [id, name] of [
    [work, "Trabalho"],
    [family, `${PRIVATE} da família`],
  ] as const) {
    // biome-ignore lint/performance/noAwaitInLoops: they keep the order they were created in.
    await run(
      phone.api.collections.create({
        params: { id },
        payload: { color: "blue", icon: "briefcase", name },
      })
    );
  }
  return { family, phone, recoveryCode, work };
};

/** A work browser: signed in by email PIN. */
const signInAtWork = async (email: string, client = makeClient()) => {
  await run(client.login.sendPin({ payload: { email } }));
  const { pin } = await mail.next();
  await run(client.login.signInWithPin({ payload: { email, pin } }));
  return client;
};

/** The only request that waits for this phone. */
const requestSeenBy = async (phone: Client) => {
  const live = await phone.connect();
  const first = await live.next();
  live.close();
  const [request] = first._tag === "Snapshot" ? first.requests : [];
  if (!request) {
    throw new Error("Nobody is waiting");
  }
  return request;
};

const decide = (phone: Client, id: string, access: AccessChoice) =>
  phone.api.browsers.approve({ params: { id }, payload: { access } });

/** A work browser that the phone lets into these **Collections**. */
const letIn = async (
  phone: Client,
  email: string,
  collections: readonly [string, ...string[]],
  hours: 8 | 720 | 2160 = 720
) => {
  const work = await signInAtWork(email);
  await run(work.api.browser.ask());
  const { id } = await requestSeenBy(phone);
  await run(decide(phone, id, { _tag: "Restricted", collections, hours }));
  return work;
};

const ownerOf = (client: Client) =>
  run(Effect.map(client.api.browser.current(), ({ owner }) => owner));

/** The status and the whole answer to a raw request. */
const raw = async (client: Client, path: string, init?: RequestInit) => {
  const response = await client.fetch(path, init);
  return `${response.status} ${await response.text()}`;
};
const put = (body: object): RequestInit => ({
  body: JSON.stringify(body),
  headers: { "content-type": "application/json" },
  method: "PUT",
});

it("lets a work browser see one collection for as long as the phone says", async () => {
  const email = "ana@example.com";
  const { family, phone, work } = await phoneOf(email);
  const shared = await run(
    write(phone, { body: "ata da reunião", collection: work })
  );
  await run(write(phone, { body: `${PRIVATE} da Inbox` }));
  await run(write(phone, { body: `${PRIVATE} de casa`, collection: family }));
  const laptop = await signInAtWork(email);
  const asked = await run(laptop.api.browser.ask());
  const request = await requestSeenBy(phone);
  expect(request).toMatchObject({ restricted: true });
  expect(asked).toEqual({ _tag: "AwaitingApproval", number: request.number });
  const waiting = await laptop.connect({}, WAITING_PATH);
  const before = Date.now();

  await run(
    decide(phone, request.id, {
      _tag: "Restricted",
      collections: [work],
      hours: 8,
    })
  );

  await waiting.closed;
  const status = await statusOf(laptop);
  if (status._tag !== "Restricted") {
    throw new Error(status._tag);
  }
  expect(status.expiresAt - before).toBeGreaterThanOrEqual(8 * HOUR);
  expect(status.expiresAt - before).toBeLessThan(8 * HOUR + 60_000);
  const live = await laptop.connect();
  expect(await live.next()).toEqual({
    _tag: "Snapshot",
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
    requests: [],
  });
  expect(await run(laptop.api.browser.current())).toMatchObject({
    personal: false,
    restricted: true,
  });
  // The phone now says who can see each one.
  const seen = await (await phone.connect()).next();
  expect(seen).toMatchObject({
    collections: [
      { id: work, sharedUntil: status.expiresAt },
      { id: family, sharedUntil: null },
    ],
  });
});

it("tells a work browser nothing before it is approved", async () => {
  const email = "bia@example.com";
  const { phone, recoveryCode, work } = await phoneOf(email);
  const id = await run(write(phone, { body: PRIVATE, collection: work }));
  const laptop = await signInAtWork(email);
  await run(laptop.api.browser.ask());
  const { api } = laptop;
  const { id: request } = await requestSeenBy(phone);

  const answers = [
    await raw(laptop, "/api/browser"),
    await raw(laptop, LIVE_PATH, { headers: { upgrade: "websocket" } }),
    await raw(laptop, "/api/browsers"),
    await raw(laptop, "/api/browsers/end-others", { method: "POST" }),
    await raw(laptop, `/api/browsers/${request}`, { method: "DELETE" }),
    await raw(laptop, `/api/browsers/requests/${request}/refusal`, {
      method: "POST",
    }),
    await raw(
      laptop,
      `/api/collections/${crypto.randomUUID()}`,
      put({ color: "blue", icon: "book", name: "Minha" })
    ),
  ];

  expect(answers[0]).toContain('"AwaitingApproval"');
  expect(answers.slice(1).map((answer) => answer.slice(0, 3))).toEqual(
    answers.slice(1).map(() => "403")
  );
  const said = answers.join("\n");
  expect(said).not.toContain(PRIVATE);
  expect(said).not.toContain("Trabalho");
  expect(said).not.toContain(work);
  expect(said).not.toContain(id);
  // Nor may it let itself in, with any access.
  for (const access of [
    { _tag: "Personal" as const },
    {
      _tag: "Restricted" as const,
      collections: [work] as const,
      hours: 8 as const,
    },
  ]) {
    // biome-ignore lint/performance/noAwaitInLoops: the second must fail after the first did.
    expect(await failure(decide(laptop, request, access))).toBe("Unapproved");
  }
  expect(await failure(api.browser.activate())).toBe("Unapproved");
  expect(
    await failure(api.browser.recover({ payload: { recoveryCode } }))
  ).toBe("Unapproved");
  expect(
    await failure(
      api.browser.confirmRecoveryCode({ payload: { recoveryCode } })
    )
  ).toBe("Unapproved");
  expect((await requestSeenBy(phone)).id).toBe(request);
});

it("never gives an email PIN more than the phone may choose for it", async () => {
  const email = "caio@example.com";
  const { phone, work } = await phoneOf(email);
  const laptop = await signInAtWork(email);
  await run(laptop.api.browser.ask());
  const { id } = await requestSeenBy(phone);

  // As an app from before work access would answer.
  expect(await failure(decide(phone, id, { _tag: "Personal" }))).toBe(
    "AccessNotAllowed"
  );
  const unknown = [work, crypto.randomUUID()] as const;
  expect(
    await failure(
      decide(phone, id, { _tag: "Restricted", collections: unknown, hours: 8 })
    )
  ).toBe("AccessNotAllowed");
  const decision = (access: object) =>
    phone.fetch(`/api/browsers/requests/${id}/approval`, {
      ...put({ access }),
      method: "POST",
    });
  const wrong = await Promise.all([
    decision({ _tag: "Restricted", collections: [], hours: 8 }),
    decision({ _tag: "Restricted", collections: [work], hours: 100_000 }),
  ]);
  expect(wrong.map(({ status }) => status)).toEqual([400, 400]);
  // Every refused choice leaves the request waiting.
  expect(await statusOf(laptop)).toMatchObject({ _tag: "AwaitingApproval" });

  const personal = makeClient();
  await personal.signIn(email);
  await run(personal.api.browser.ask());
  const live = await phone.connect();
  const first = await live.next();
  const google =
    first._tag === "Snapshot"
      ? first.requests.find(({ restricted }) => !restricted)
      : undefined;
  expect(
    await failure(
      decide(phone, google?.id ?? "", {
        _tag: "Restricted",
        collections: [work],
        hours: 8,
      })
    )
  ).toBe("AccessNotAllowed");
});

it("gives a trusted browser nothing while it is signed in by email PIN", async () => {
  const email = "duda@example.com";
  const { phone } = await phoneOf(email);
  await run(write(phone, { body: PRIVATE }));

  await signInAtWork(email, phone);

  expect(await run(phone.api.browser.current())).toMatchObject({
    personal: false,
    restricted: true,
    status: { _tag: "NotAsked" },
  });
  expect((await phone.fetch("/api/browsers")).status).toBe(403);
  await expect(phone.connect()).rejects.toThrow("HTTP 403");

  await phone.signIn(email);
  expect(await statusOf(phone)).toMatchObject({ _tag: "Trusted" });
});

it("shows changes live and takes a note away once it leaves the collection", async () => {
  const email = "eva@example.com";
  const { family, phone, work } = await phoneOf(email);
  const laptop = await letIn(phone, email, [work]);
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

  // A new private Collection only repeats what this one may know.
  const events = [await live.next(), await live.next()];
  expect(events).toMatchObject([
    { _tag: "CollectionsChanged", collections: [{ id: work }] },
    { _tag: "NoteWritten", note: { body: "último" } },
  ]);
  expect(live.raw.join("")).not.toContain(PRIVATE);
});

it("answers the same for a hidden note and one that does not exist", async () => {
  const email = "fred@example.com";
  const { family, phone, work } = await phoneOf(email);
  const inbox = await run(write(phone, { body: PRIVATE }));
  const home = await run(write(phone, { body: PRIVATE, collection: family }));
  const shared = await run(write(phone, { body: "comum", collection: work }));
  const laptop = await letIn(phone, email, [work]);
  const attempt = (id: string, change: Partial<NoteWrite> = {}) =>
    raw(
      laptop,
      `/api/notes/${id}`,
      put({
        baseRevision: 0,
        body: "tentativa",
        operationId: crypto.randomUUID(),
        title: "",
        ...change,
      })
    );

  const missing = await attempt(crypto.randomUUID(), { baseRevision: 1 });

  expect(missing).toContain('"NotFound"');
  const answers = await Promise.all([
    attempt(inbox),
    attempt(inbox, { baseRevision: 1 }),
    attempt(inbox, { body: "x".repeat(600_000) }),
    attempt(home, { baseRevision: 1, collection: work }),
    // It reads and copies. Writing at work comes later.
    attempt(shared, { baseRevision: 1 }),
    attempt(crypto.randomUUID(), { collection: work }),
  ]);
  expect(answers).toEqual(answers.map(() => missing));
});

it("stops everything when the time is over, on open connections too", async () => {
  const email = "gil@example.com";
  const { phone, work } = await phoneOf(email);
  await run(write(phone, { body: "ata", collection: work }));
  const laptop = await letIn(phone, email, [work], 8);
  const owner = await ownerOf(phone);
  const live = await laptop.connect();
  await live.next();
  await hibernate(owner);
  // Signing in again does not extend it.
  await signInAtWork(email, laptop);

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
  expect(await run(laptop.api.browser.ask())).toMatchObject({
    _tag: "AwaitingApproval",
  });
  await expect(laptop.connect()).rejects.toThrow("HTTP 403");
});

it("lists a work browser on the phone, which can end its access", async () => {
  const email = "helena@example.com";
  const { phone, work } = await phoneOf(email);
  await run(write(phone, { body: "ata", collection: work }));
  const laptop = await letIn(phone, email, [work]);
  const live = await laptop.connect();
  await live.next();

  const list = await run(phone.api.browsers.list());

  const listed = list.find(({ current }) => !current);
  expect(listed).toMatchObject({
    access: { _tag: "Restricted", collections: [work] },
    connected: true,
  });
  await run(phone.api.browsers.end({ params: { id: listed?.id ?? "" } }));
  expect(await live.closed).toBe(4401);
  expect(await statusOf(laptop)).toEqual({ _tag: "Ended" });
  await expect(laptop.connect()).rejects.toThrow("HTTP 403");
  expect(await run(phone.api.browsers.list())).toHaveLength(1);
});

it("ends work access when the owner ends all others or recovers", async () => {
  const email = "ivo@example.com";
  const { phone, recoveryCode, work } = await phoneOf(email);
  const first = await letIn(phone, email, [work]);
  await run(phone.api.browsers.endOthers());
  expect(await statusOf(first)).toEqual({ _tag: "Ended" });

  const second = await letIn(phone, email, [work]);
  const live = await second.connect();
  await live.next();
  const next = makeClient();
  await next.signIn(email);
  await run(next.api.browser.recover({ payload: { recoveryCode } }));

  expect(await live.closed).toBe(4401);
  expect(await statusOf(second)).toEqual({ _tag: "Ended" });
});

it("keeps a work browser's access through a new login of the same browser", async () => {
  const email = "lia@example.com";
  const { phone, work } = await phoneOf(email);
  const laptop = await letIn(phone, email, [work], 2160);
  const status = await statusOf(laptop);
  pass(31 * DAY);
  expect((await laptop.fetch("/api/browser")).status).toBe(401);

  await signInAtWork(email, laptop);

  expect(await statusOf(laptop)).toEqual(status);
  // The PIN alone, in any other browser, shows nothing.
  expect(await statusOf(await signInAtWork(email))).toEqual({
    _tag: "NotAsked",
  });
});
