import type { NoteWrite } from "@pingo/domain";
import { Effect } from "effect";
import { expect, it, vi } from "vitest";
import { invite, makeClient } from "./client.ts";
import { failure, signedIn } from "./work.ts";

const DAY = 24 * 60 * 60 * 1000;
const run = Effect.runPromise;

const save = (body: string): NoteWrite => ({
  baseRevision: 0,
  body,
  operationId: crypto.randomUUID(),
  title: "",
});

const statusOf = (client: ReturnType<typeof makeClient>) =>
  Effect.map(client.api.browser.current(), ({ status }) => status);

const write = (client: ReturnType<typeof makeClient>, body: string) =>
  client.api.notes.write({
    params: { id: crypto.randomUUID() },
    payload: save(body),
  });

it("takes an invited person from Google straight to the notes, on any browser", async () => {
  await invite("ana@example.com");
  const phone = makeClient();
  expect(await failure(statusOf(phone))).toBe("Unauthenticated");
  expect(await failure(phone.api.browser.enter())).toBe("Unauthenticated");

  expect(await phone.signIn("ana@example.com")).toBe("/");
  // Nothing opens by itself: a link on another site also sends a login.
  expect(await run(statusOf(phone))).toEqual({ _tag: "New" });
  expect(await failure(write(phone, "cedo demais"))).toBe("Unapproved");
  await expect(phone.connect()).rejects.toThrow("HTTP 403");

  expect(await run(phone.api.browser.enter())).toMatchObject({
    personal: true,
    restricted: false,
    status: { _tag: "Trusted" },
  });
  await run(write(phone, "primeira nota"));

  const laptop = makeClient();
  await laptop.signIn("ana@example.com");
  await run(laptop.api.browser.enter());
  const live = await laptop.connect();
  expect(await live.next()).toMatchObject({
    notes: [{ body: "primeira nota" }],
  });
  // A second window of the same browser enters too, and it stays one browser.
  await run(laptop.api.browser.enter());
  expect(await run(phone.api.browsers.list())).toHaveLength(2);
});

it("keeps trusting the browser after its login expires", async () => {
  const phone = await signedIn("elisa@example.com");
  await run(write(phone, "continua aqui"));
  const live = await phone.connect();
  await live.next();

  vi.useFakeTimers({ now: Date.now() + 31 * DAY, toFake: ["Date"] });
  try {
    expect(await run(Effect.flip(statusOf(phone)))).toMatchObject({
      _tag: "Unauthenticated",
    });
    await expect(phone.connect()).rejects.toThrow("HTTP 401");

    await phone.signIn("elisa@example.com");

    expect(await run(statusOf(phone))).toMatchObject({ _tag: "Trusted" });
    const again = await phone.connect();
    expect(await again.next()).toMatchObject({
      notes: [{ body: "continua aqui" }],
    });
  } finally {
    vi.useRealTimers();
  }
});

it("renews the login of a browser in use", async () => {
  const phone = await signedIn("fabio@example.com");
  vi.useFakeTimers({ now: Date.now() + 20 * DAY, toFake: ["Date"] });
  try {
    await run(statusOf(phone));
    vi.setSystemTime(Date.now() + 20 * DAY);
    expect(await run(statusOf(phone))).toMatchObject({
      _tag: "Trusted",
    });
  } finally {
    vi.useRealTimers();
  }
});

it("ends the live connections of a browser that signs out", async () => {
  const phone = await signedIn("gil@example.com");
  const live = await phone.connect();
  await live.next();

  await run(phone.login.end());

  expect(await live.closed).toBe(4401);
  await expect(phone.connect()).rejects.toThrow("HTTP 401");
  expect(await run(phone.login.current())).toBeNull();
});

it("never shares identical notes between two people", async () => {
  const [helena, ivo] = await Promise.all([
    signedIn("helena@example.com"),
    signedIn("ivo@example.com"),
  ]);
  const live = await ivo.connect();
  await live.next();
  const id = crypto.randomUUID();
  const params = { id };

  const first = await run(
    helena.api.notes.write({ params, payload: save("mesma nota") })
  );
  await run(
    helena.api.notes.write({
      params,
      payload: { ...save("mesma nota, só da Helena"), baseRevision: 1 },
    })
  );
  const second = await run(
    ivo.api.notes.write({ params, payload: save("mesma nota") })
  );

  expect([first.revision, second.revision]).toEqual([1, 1]);
  expect(await live.next()).toMatchObject({
    note: { body: "mesma nota", id, revision: 1 },
  });
  expect(live.raw).toHaveLength(2);
  expect(live.raw.join("")).not.toContain("Helena");
});
