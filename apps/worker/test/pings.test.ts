import { Effect } from "effect";
import { expect, it } from "vitest";
import { hibernate, makeClient } from "./client.ts";

const run = Effect.runPromise;

it("shows a ping from one browser on the owner's other browser", async () => {
  const phone = makeClient("ana");
  const laptop = makeClient("ana");
  const live = await laptop.connect();
  expect(await live.next()).toEqual({ _tag: "Snapshot", pings: { count: 0 } });

  expect(await run(phone.api.pings.record())).toEqual({ count: 1 });

  expect(await live.next()).toEqual({
    _tag: "PingRecorded",
    pings: { count: 1 },
  });
  expect(await run(laptop.api.pings.read())).toEqual({ count: 1 });
});

it("keeps live connections and data through hibernation", async () => {
  const phone = makeClient("bia");
  const laptop = makeClient("bia");
  const live = await laptop.connect();
  await live.next();
  await run(phone.api.pings.record());
  await live.next();

  await hibernate("bia");
  await run(phone.api.pings.record());

  expect(await live.next()).toEqual({
    _tag: "PingRecorded",
    pings: { count: 2 },
  });
});

it("recovers missed pings when a browser reconnects", async () => {
  const phone = makeClient("caio");
  const laptop = makeClient("caio");
  const dropped = await laptop.connect();
  await dropped.next();
  dropped.close();
  await run(phone.api.pings.record());

  const live = await laptop.connect();

  expect(await live.next()).toEqual({ _tag: "Snapshot", pings: { count: 1 } });
});

it("never shows one owner's pings to another", async () => {
  const davi = makeClient("davi");
  const eva = makeClient("eva");
  const live = await eva.connect();
  await live.next();

  await run(davi.api.pings.record());

  await run(eva.api.pings.record());
  expect(await live.next()).toEqual({
    _tag: "PingRecorded",
    pings: { count: 1 },
  });
  expect(live.raw).toHaveLength(2);
});

it("refuses a browser without an identity", async () => {
  const stranger = makeClient();

  const refusal = await run(Effect.flip(stranger.api.pings.read()));

  expect(refusal._tag).toBe("Unauthenticated");
  await expect(stranger.connect()).rejects.toThrow("HTTP 401");
});
