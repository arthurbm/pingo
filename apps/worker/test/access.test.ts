import { env } from "cloudflare:workers";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { hibernate, makeClient, ring } from "./client.ts";
import type { Client } from "./work.ts";
import {
  DAY,
  enterAs,
  failure,
  letIn,
  ownerOf,
  pass,
  phoneOf,
  run,
  signedIn,
  statusOf,
  write,
} from "./work.ts";

const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

afterEach(() => {
  vi.useRealTimers();
});

/** How the list names this browser. */
const idOf = async (client: Client) => {
  const list = await run(client.api.browsers.list());
  return list.find(({ current }) => current)?.id ?? "";
};

const end = (by: Client, id: string) =>
  run(by.api.browsers.end({ params: { id } }));

/** Who a browser is told about when it opens. */
const arrivalsSeenBy = async (client: Client) => {
  const live = await client.connect();
  const first = await live.next();
  live.close();
  return first._tag === "Snapshot" ? first.arrivals : [];
};

it("tells the other browsers when one arrives, open or not", async () => {
  const phone = await signedIn("ana@example.com");
  const tablet = await enterAs("ana@example.com");
  await run(phone.api.browsers.seeArrivals({ payload: { until: Date.now() } }));
  const live = await phone.connect();
  expect(await live.next()).toMatchObject({ arrivals: [] });
  const before = Date.now();

  const laptop = await enterAs(
    "ana@example.com",
    makeClient({ userAgent: WINDOWS })
  );

  const event = await live.next();
  const arrivals = event._tag === "ArrivalsChanged" ? event.arrivals : [];
  expect(arrivals).toEqual([
    {
      arrivedAt: expect.any(Number),
      browser: { name: "Chrome", system: "Windows" },
      id: await idOf(laptop),
    },
  ]);
  expect(arrivals[0]?.arrivedAt).toBeGreaterThanOrEqual(before);
  // One that was closed hears of it when it opens, and nobody of itself.
  expect(await arrivalsSeenBy(tablet)).toEqual(arrivals);
  expect(await arrivalsSeenBy(laptop)).toEqual([]);

  // Each browser stops hearing of it by its own answer, and only up to there.
  const until = arrivals[0]?.arrivedAt ?? 0;
  await run(phone.api.browsers.seeArrivals({ payload: { until } }));
  expect(await live.next()).toEqual({ _tag: "ArrivalsChanged", arrivals: [] });
  expect(await arrivalsSeenBy(tablet)).toHaveLength(1);
  await enterAs("ana@example.com");
  expect(await arrivalsSeenBy(phone)).toHaveLength(1);
});

it("ends a browser from the notice, with its login, while everything sleeps", async () => {
  const email = "gil@example.com";
  const phone = await signedIn(email);
  await run(write(phone, { body: "segredo do Gil" }));
  const kept = await enterAs(email);
  const lost = await enterAs(email);
  const [lostLive, keptLive] = [await lost.connect(), await kept.connect()];
  await Promise.all([lostLive.next(), keptLive.next()]);
  const [, arrival] = await arrivalsSeenBy(phone);
  await hibernate(await ownerOf(phone));

  await end(phone, arrival?.id ?? "");

  expect(await lostLive.closed).toBe(4401);
  expect(await keptLive.next()).toMatchObject({ _tag: "ArrivalsChanged" });
  expect(await arrivalsSeenBy(phone)).toHaveLength(1);
  await run(write(phone, { body: "depois de encerrar" }));
  expect(await keptLive.next()).toMatchObject({
    note: { body: "depois de encerrar" },
  });
  expect(lostLive.raw.join("")).not.toContain("depois de encerrar");

  // Its login is over. All it still hears is that it has to erase what it has.
  expect(await run(lost.login.current())).toBeNull();
  expect(await run(lost.api.browser.current())).toEqual({
    owner: await ownerOf(phone),
    personal: false,
    restricted: false,
    status: { _tag: "Ended" },
  });
  expect(await failure(lost.api.browser.enter())).toBe("Unauthenticated");
  expect(await failure(write(lost, { body: "ainda aqui?" }))).toBe(
    "Unauthenticated"
  );
  await expect(lost.connect()).rejects.toThrow("HTTP 401");
  pass(60 * DAY);
  expect(await statusOf(lost)).toEqual({ _tag: "Ended" });
  vi.useRealTimers();

  // Google brings it back, and then the others hear of it once more.
  await lost.signIn(email);
  expect(await statusOf(lost)).toEqual({ _tag: "New" });
  await run(lost.api.browser.enter());
  expect(await statusOf(lost)).toMatchObject({ _tag: "Trusted" });
  expect(await arrivalsSeenBy(phone)).toHaveLength(2);

  // A browser cannot lock itself out by mistake.
  await end(phone, await idOf(phone));
  expect(await statusOf(phone)).toMatchObject({ _tag: "Trusted" });
});

it("does not let the login of an ended browser enter as another one", async () => {
  const email = "bia@example.com";
  const phone = await signedIn(email);
  const lost = await enterAs(email);
  const lostId = await idOf(lost);
  // Signed in before the end, and never opened Pingo until after it.
  const late = makeClient();
  await late.signIn(email);

  // A login only works together with the browser that first used it.
  phone.dropCredential();
  expect(await failure(phone.api.browser.current())).toBe("Unauthenticated");
  expect(await failure(phone.api.browser.enter())).toBe("Unauthenticated");
  await enterAs(email, phone);
  await end(phone, lostId);

  lost.dropCredential();
  expect(await failure(lost.api.browser.current())).toBe("Unauthenticated");
  expect(await failure(lost.api.browser.enter())).toBe("Unauthenticated");
  expect(await failure(late.api.browser.enter())).toBe("Unauthenticated");
  await enterAs(email, late);
  expect(await statusOf(late)).toMatchObject({ _tag: "Trusted" });
});

it("tells an expired login apart from an ended access", async () => {
  const email = "caio@example.com";
  const phone = await signedIn(email);
  await run(write(phone, { body: "continua aqui" }));
  pass(31 * DAY);

  // The app keeps what was not sent, because nobody ended anything.
  expect(await failure(phone.api.browser.current())).toBe("Unauthenticated");
  await phone.signIn(email);

  expect(await statusOf(phone)).toMatchObject({ _tag: "Trusted" });
  expect(await run(phone.api.browsers.list())).toHaveLength(1);
});

it("only ends browsers of the same owner", async () => {
  const phone = await signedIn("davi@example.com");
  const stranger = await signedIn("eva@example.com");
  const strangerId = await idOf(stranger);

  await end(phone, strangerId);
  await run(phone.api.browsers.endOthers());

  expect(await statusOf(stranger)).toMatchObject({ _tag: "Trusted" });
  expect(await run(stranger.login.current())).not.toBeNull();
});

it("lists each browser with its access and last use", async () => {
  const email = "fabio@example.com";
  const phone = await signedIn(email);
  const laptop = await enterAs(email, makeClient({ userAgent: WINDOWS }));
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

it("leaves one browser when all end each other at once", async () => {
  const email = "helena@example.com";
  const all = [
    await signedIn(email),
    await enterAs(email),
    await enterAs(email),
  ];
  const lives = await Promise.all(all.map((client) => client.connect()));
  await hibernate(await ownerOf(all[0] as Client));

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
});

it("forgets a browser that signs out", async () => {
  const email = "ivo@example.com";
  const phone = await signedIn(email);
  const laptop = await enterAs(email);

  await run(laptop.login.end());

  expect(await run(phone.api.browsers.list())).toHaveLength(1);
  expect(await arrivalsSeenBy(phone)).toEqual([]);
  // It left by itself, so there is nothing to hear and nothing to go back to.
  expect(await failure(laptop.api.browser.current())).toBe("Unauthenticated");
  await laptop.signIn(email);
  expect(await statusOf(laptop)).toEqual({ _tag: "New" });
});

it("closes a connection when its login expires", async () => {
  const email = "katia@example.com";
  const phone = await signedIn(email);
  const live = await phone.connect();
  await live.next();
  const owner = await ownerOf(phone);
  await hibernate(owner);

  pass(31 * DAY);
  const laptop = await enterAs(email);
  await run(write(laptop, { body: "com a entrada vencida" }));
  expect(await ring(owner)).toBe(true);

  expect(await live.closed).toBe(4401);
  expect(live.raw.join("")).not.toContain("com a entrada vencida");
});

it("tells a browser that its access ended, whatever it had for work before", async () => {
  const email = "lia@example.com";
  const { phone, work } = await phoneOf(email);
  const tablet = await letIn(phone, [work], 8);
  pass(DAY);
  await phone.signIn(email);
  expect(await statusOf(tablet)).toEqual({ _tag: "AccessExpired" });
  await enterAs(email, tablet);

  await end(phone, await idOf(tablet));

  expect(await run(tablet.api.browser.current())).toMatchObject({
    restricted: false,
    status: { _tag: "Ended" },
  });
  // It heard that, and is a work browser from the next approval on. Ending the
  // others again does not bring the old end back.
  const { phone: other, work: theirs } = await phoneOf("mia@example.com");
  pass(1000);
  await letIn(other, [theirs], 8, tablet);
  await run(phone.api.browsers.endOthers());
  expect(await statusOf(tablet)).toMatchObject({ _tag: "Restricted" });
});

it("finishes ending the others when it is repeated", async () => {
  const email = "nina@example.com";
  const phone = await signedIn(email);
  const lost = await enterAs(email);
  await env.IDENTITY.exec(
    "CREATE TRIGGER fail BEFORE DELETE ON session BEGIN SELECT RAISE(ABORT, 'down'); END"
  );
  await expect(run(phone.api.browsers.endOthers())).rejects.toThrow();
  await env.IDENTITY.exec("DROP TRIGGER fail");
  // The access ended at once, and the login did not.
  expect(await run(lost.login.current())).not.toBeNull();

  await run(phone.api.browsers.endOthers());

  expect(await run(lost.login.current())).toBeNull();
  expect(await statusOf(lost)).toEqual({ _tag: "Ended" });
  expect(await statusOf(phone)).toMatchObject({ _tag: "Trusted" });
});
