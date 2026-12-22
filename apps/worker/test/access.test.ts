import type { BrowserStatus } from "@pingo/domain";
import { WAITING_PATH } from "@pingo/domain";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { hibernate, invite, makeClient, rewind, ring } from "./client.ts";

/** All that a waiting browser may ever hear. */
const SESSION_CHANGED = '{"_tag":"SessionChanged"}';

const TWO_DIGITS = /^[1-9]\d$/u;
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

const run = Effect.runPromise;
/** Runs what must fail, and returns the tag of its error. */
const failure = <A, E extends { readonly _tag: string }>(
  effect: Effect.Effect<A, E>
) => run(Effect.map(Effect.flip(effect), ({ _tag }) => _tag));
type Client = ReturnType<typeof makeClient>;

const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const personal = { access: { _tag: "Personal" as const } };

const statusOf = (client: Client) =>
  run(Effect.map(client.api.browser.current(), ({ status }) => status));

const write = (client: Client, body: string) =>
  client.api.notes.write({
    params: { id: crypto.randomUUID() },
    payload: {
      baseRevision: 0,
      body,
      operationId: crypto.randomUUID(),
      title: "",
    },
  });

/** Signs in an invited person and activates their first browser. */
const activated = async (email: string) => {
  await invite(email);
  const client = makeClient();
  await client.signIn(email);
  const { recoveryCode } = await run(client.api.browser.activate());
  await run(
    client.api.browser.confirmRecoveryCode({ payload: { recoveryCode } })
  );
  return { client, recoveryCode };
};

/** Another browser of the same person, signed in and asking for access. */
const asking = async (email: string) => {
  const client = makeClient();
  await client.signIn(email);
  const status = await run(client.api.browser.ask());
  return { client, number: numberIn(status) };
};

const numberIn = (status: BrowserStatus) => {
  if (status._tag !== "AwaitingApproval") {
    throw new Error(`Not waiting: ${status._tag}`);
  }
  return status.number;
};

const ownerOf = (client: Client) =>
  run(Effect.map(client.api.browser.current(), ({ owner }) => owner));

const approve = (client: Client, id = "") =>
  client.api.browsers.approve({ params: { id }, payload: personal });

const recover = (client: Client, recoveryCode: string) =>
  client.api.browser.recover({ payload: { recoveryCode } });

/** A second trusted browser, let in by the first. */
const approved = async (phone: Client, email: string) => {
  const { client } = await asking(email);
  const [request] = await requestsSeenBy(phone);
  await run(approve(phone, request?.id));
  return client;
};

const pass = (millis: number) =>
  vi.useFakeTimers({ now: Date.now() + millis, toFake: ["Date"] });
afterEach(() => {
  vi.useRealTimers();
});

/** How the list names this browser. */
const idOf = async (client: Client) => {
  const list = await run(client.api.browsers.list());
  return list.find(({ current }) => current)?.id ?? "";
};

/** The requests a trusted browser sees when it connects. */
const requestsSeenBy = async (client: Client) => {
  const live = await client.connect();
  const first = await live.next();
  live.close();
  return first._tag === "Snapshot" ? first.requests : [];
};

it("lets a browser in once a trusted one approves its live request", async () => {
  const { client: phone } = await activated("ana@example.com");
  await run(write(phone, "segredo da Ana"));
  const live = await phone.connect();
  expect(await live.next()).toMatchObject({ requests: [] });
  const laptop = makeClient({ userAgent: WINDOWS });
  await laptop.signIn("ana@example.com");
  expect(await statusOf(laptop)).toEqual({ _tag: "NotAsked" });

  const number = numberIn(await run(laptop.api.browser.ask()));

  expect(number).toMatch(TWO_DIGITS);
  const event = await live.next();
  const request =
    event._tag === "RequestsChanged" ? event.requests[0] : undefined;
  expect(request).toEqual({
    browser: { name: "Chrome", system: "Windows" },
    id: expect.any(String),
    number,
    requestedAt: expect.any(Number),
    restricted: false,
  });
  // Asking twice, as a second window would, keeps the same request.
  expect(numberIn(await run(laptop.api.browser.ask()))).toBe(number);
  const waiting = await laptop.connect({}, WAITING_PATH);
  await run(write(phone, "outra nota, com o pedido aberto"));
  await live.next();

  await run(approve(phone, request?.id));

  await waiting.closed;
  expect(waiting.raw).toEqual([SESSION_CHANGED]);
  expect(await statusOf(laptop)).toEqual({
    _tag: "Trusted",
    recoveryCodeStored: true,
  });
  expect(await live.next()).toEqual({ _tag: "RequestsChanged", requests: [] });
  expect(await (await laptop.connect()).next()).toMatchObject({
    notes: expect.arrayContaining([
      expect.objectContaining({ body: "segredo da Ana" }),
    ]),
  });
});

it("decides a request once, and only from a trusted browser", async () => {
  const { client: phone } = await activated("bia@example.com");
  const { client: laptop } = await asking("bia@example.com");
  const { client: stranger } = await activated("caio@example.com");
  const [request] = await requestsSeenBy(phone);
  const params = { id: request?.id ?? "" };
  const waiting = await laptop.connect({}, WAITING_PATH);

  // Not by itself, not without a decision, and not by somebody else's browser.
  expect(await failure(approve(laptop, params.id))).toBe("Unapproved");
  expect(await failure(laptop.api.browsers.list())).toBe("Unapproved");
  expect(await failure(laptop.api.browsers.endOthers())).toBe("Unapproved");
  expect(
    await failure(
      laptop.api.browsers.end({ params: { id: crypto.randomUUID() } })
    )
  ).toBe("Unapproved");
  expect(await failure(approve(stranger, params.id))).toBe("RequestGone");

  await run(phone.api.browsers.refuse({ params }));

  await waiting.closed;
  expect(waiting.raw).toEqual([SESSION_CHANGED]);
  expect(await statusOf(laptop)).toEqual({ _tag: "Refused" });
  expect(await requestsSeenBy(phone)).toEqual([]);
  expect(await failure(approve(phone, params.id))).toBe("RequestGone");
  await expect(laptop.connect()).rejects.toThrow("HTTP 403");
  await expect(laptop.connect({}, WAITING_PATH)).rejects.toThrow("HTTP 409");

  // Asking again is a new request, and an approval of it works only once.
  await run(laptop.api.browser.ask());
  const [again] = await requestsSeenBy(phone);
  expect(again?.id).not.toBe(params.id);
  await run(approve(phone, again?.id));
  expect(await failure(approve(phone, again?.id))).toBe("RequestGone");
  expect(await statusOf(laptop)).toMatchObject({ _tag: "Trusted" });
});

it("drops a request after 10 minutes, while both browsers sleep", async () => {
  const { client: phone } = await activated("davi@example.com");
  const { client: laptop } = await asking("davi@example.com");
  const [request] = await requestsSeenBy(phone);
  const live = await phone.connect();
  await live.next();
  const waiting = await laptop.connect({}, WAITING_PATH);
  const owner = await ownerOf(phone);
  await hibernate(owner);

  pass(9 * MINUTE);
  expect(await statusOf(laptop)).toMatchObject({ _tag: "AwaitingApproval" });
  pass(MINUTE);
  // Late or not, the alarm does not decide.
  expect(await failure(approve(phone, request?.id))).toBe("RequestGone");
  expect(await ring(owner)).toBe(true);

  await waiting.closed;
  expect(await live.next()).toEqual({ _tag: "RequestsChanged", requests: [] });
  expect(await statusOf(laptop)).toEqual({ _tag: "Expired" });
  await run(laptop.api.browser.ask());
  expect(await live.next()).toMatchObject({ requests: [{}] });
});

it("keeps five requests at most, and forgets one that signs out", async () => {
  const { client: phone } = await activated("eva@example.com");
  const clients: Client[] = [];
  for (let count = 0; count < 6; count += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: the order decides which one gives way.
    clients.push((await asking("eva@example.com")).client);
  }

  const seen = await requestsSeenBy(phone);
  expect(seen).toHaveLength(5);
  expect(new Set(seen.map(({ number }) => number)).size).toBe(5);
  expect(await statusOf(clients[0] ?? phone)).toEqual({ _tag: "Expired" });

  await run((clients[5] ?? phone).login.end());
  expect(await requestsSeenBy(phone)).toHaveLength(4);
});

it("lists each browser with its access and last use", async () => {
  const { client: phone } = await activated("fabio@example.com");
  const laptop = makeClient({ userAgent: WINDOWS });
  await laptop.signIn("fabio@example.com");
  await run(laptop.api.browser.ask());
  const [request] = await requestsSeenBy(phone);
  await run(approve(phone, request?.id));
  const live = await laptop.connect();

  pass(DAY);
  await statusOf(phone);

  const list = await run(phone.api.browsers.list());
  const [mine, other] = list;
  expect(list).toHaveLength(2);
  expect(mine).toMatchObject({
    access: { _tag: "Personal" },
    connected: false,
    current: true,
    lastUsedAt: Date.now(),
  });
  expect(other).toMatchObject({
    access: { _tag: "Personal" },
    browser: { name: "Chrome", system: "Windows" },
    connected: true,
    current: false,
  });
  expect(other?.lastUsedAt).toBeLessThan(Date.now() - DAY / 2);

  // Closing Pingo is the last time it was used.
  const closedAt = Date.now();
  live.close();
  await vi.waitFor(async () => {
    const listed = await run(phone.api.browsers.list());
    const closed = listed.find(({ current }) => !current);
    expect(closed?.connected).toBe(false);
    expect(closed?.lastUsedAt).toBeGreaterThanOrEqual(closedAt);
  });
});

it("ends another browser everywhere, even while everything sleeps", async () => {
  const { client: phone } = await activated("gil@example.com");
  const lost = await approved(phone, "gil@example.com");
  const kept = await approved(phone, "gil@example.com");
  const [lostLive, keptLive] = [await lost.connect(), await kept.connect()];
  await Promise.all([lostLive.next(), keptLive.next()]);
  const lostId = await idOf(lost);
  await hibernate(await ownerOf(phone));

  await run(phone.api.browsers.end({ params: { id: lostId } }));

  expect(await lostLive.closed).toBe(4401);
  await run(write(phone, "depois de encerrar"));
  expect(await keptLive.next()).toMatchObject({
    note: { body: "depois de encerrar" },
  });
  expect(lostLive.raw.join("")).not.toContain("depois de encerrar");
  expect(await failure(write(lost, "ainda aqui?"))).toBe("Unapproved");
  expect(await failure(approve(lost, "any"))).toBe("Unapproved");
  await expect(lost.connect()).rejects.toThrow("HTTP 403");
  expect(await run(lost.api.browser.current())).toMatchObject({
    personal: false,
    status: { _tag: "Ended" },
  });
  // Signing in again does not bring the access back, only another request.
  await lost.signIn("gil@example.com");
  expect(await statusOf(lost)).toEqual({ _tag: "Ended" });
  expect(await run(lost.api.browser.ask())).toMatchObject({
    _tag: "AwaitingApproval",
  });

  // A browser cannot lock itself out by mistake.
  await run(phone.api.browsers.end({ params: { id: await idOf(phone) } }));
  expect(await statusOf(phone)).toMatchObject({ _tag: "Trusted" });
});

it("leaves one browser when all end each other at once", async () => {
  const { client: phone } = await activated("helena@example.com");
  const others = [
    await approved(phone, "helena@example.com"),
    await approved(phone, "helena@example.com"),
  ];
  const { client: outsider } = await asking("helena@example.com");
  const all = [phone, ...others];
  const lives = await Promise.all(all.map((client) => client.connect()));
  await hibernate(await ownerOf(phone));

  await Promise.all(
    all.map((client) => run(Effect.ignore(client.api.browsers.endOthers())))
  );

  const statuses = await Promise.all(all.map(statusOf));
  expect(statuses.map(({ _tag }) => _tag).toSorted()).toEqual([
    "Ended",
    "Ended",
    "Trusted",
  ]);
  const closed = lives.filter((_, index) => statuses[index]?._tag === "Ended");
  expect(await Promise.all(closed.map((live) => live.closed))).toEqual([
    4401, 4401,
  ]);
  expect(await statusOf(outsider)).toEqual({ _tag: "Refused" });
});

it("recovers with the code once, and ends everything before it", async () => {
  const { client: phone, recoveryCode } = await activated("ivo@example.com");
  await run(write(phone, "continua comigo"));
  const live = await phone.connect();
  await live.next();
  const { client: other } = await asking("ivo@example.com");
  const { client: laptop } = await asking("ivo@example.com");
  const owner = await ownerOf(phone);
  await hibernate(owner);

  expect(await failure(recover(laptop, "AAAAA-AAAAA"))).toBe(
    "RecoveryCodeRefused"
  );
  expect(await failure(recover(makeClient(), recoveryCode))).toBe(
    "Unauthenticated"
  );
  // As typed from paper, and from two browsers at once.
  const typed = recoveryCode.toLowerCase().replaceAll("-", " ");
  const attempts = await Promise.all(
    [laptop, other].map((client) =>
      run(
        recover(client, typed).pipe(
          Effect.map((next) => ({ client, next: next.recoveryCode })),
          Effect.catchTag("RecoveryCodeRefused", () => Effect.succeed(null))
        )
      )
    )
  );

  const [winner, ...more] = attempts.filter((attempt) => attempt !== null);
  expect(more).toEqual([]);
  if (!winner) {
    throw new Error("Nobody recovered");
  }
  expect(winner.next).not.toBe(recoveryCode);
  expect(await live.closed).toBe(4401);
  expect(await statusOf(phone)).toEqual({ _tag: "Ended" });
  expect(await statusOf(winner.client)).toEqual({
    _tag: "Trusted",
    recoveryCodeStored: false,
  });
  expect(await run(winner.client.api.browsers.list())).toHaveLength(1);
  expect(await (await winner.client.connect()).next()).toMatchObject({
    notes: [{ body: "continua comigo" }],
  });
  // First activation stays closed, and the used code is worth nothing.
  expect(await failure(phone.api.browser.activate())).toBe("AlreadyActivated");
  expect(await failure(recover(phone, recoveryCode))).toBe(
    "RecoveryCodeRefused"
  );
  await run(recover(phone, winner.next));
  expect(await statusOf(winner.client)).toEqual({ _tag: "Ended" });
});

it("stops checking recovery codes after five wrong ones", async () => {
  const { client: phone, recoveryCode } = await activated("joana@example.com");
  const { client: laptop } = await asking("joana@example.com");
  const guesses = await Promise.all(
    Array.from({ length: 6 }, () => failure(recover(laptop, "AAAAA")))
  );
  expect(guesses.toSorted()).toEqual([
    ...Array.from({ length: 5 }, () => "RecoveryCodeRefused"),
    "TooManyAttempts",
  ]);
  // Not even the right one, and not from another browser either.
  const { client: another } = await asking("joana@example.com");
  expect(await failure(recover(another, recoveryCode))).toBe("TooManyAttempts");
  expect(await statusOf(phone)).toMatchObject({ _tag: "Trusted" });

  pass(15 * MINUTE);
  await run(recover(laptop, recoveryCode));
  expect(await statusOf(laptop)).toMatchObject({ _tag: "Trusted" });
});

it("closes a connection when its login expires", async () => {
  const { client: phone } = await activated("katia@example.com");
  const live = await phone.connect();
  await live.next();
  const laptop = await approved(phone, "katia@example.com");
  const owner = await ownerOf(phone);
  await hibernate(owner);

  pass(31 * DAY);
  await laptop.signIn("katia@example.com");
  await run(write(laptop, "com a entrada vencida"));
  expect(await ring(owner)).toBe(true);

  expect(await live.closed).toBe(4401);
  expect(live.raw.join("")).not.toContain("com a entrada vencida");
});

it("keeps an owner from before this version as they were", async () => {
  const { client: phone, recoveryCode } = await activated("lia@example.com");
  await run(write(phone, "de antes"));
  const owner = await ownerOf(phone);
  await rewind(owner);

  expect(await statusOf(phone)).toEqual({
    _tag: "Trusted",
    recoveryCodeStored: true,
  });
  expect(await (await phone.connect()).next()).toMatchObject({
    notes: [{ body: "de antes" }],
  });
  const { client: laptop } = await asking("lia@example.com");
  await run(recover(laptop, recoveryCode));
  expect(await statusOf(laptop)).toMatchObject({ _tag: "Trusted" });
});
