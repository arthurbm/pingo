import type { NoteWrite } from "@pingo/domain";
import { Effect } from "effect";
import { expect, it, vi } from "vitest";
import { invite, makeClient } from "./client.ts";

const DAY = 24 * 60 * 60 * 1000;
const CODE = /^[0-9A-HJKMNP-TV-Z]{5}(?:-[0-9A-HJKMNP-TV-Z]{5}){4}$/u;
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

it("lets an invited person in only after activating the browser", async () => {
  await invite("ana@example.com");
  const phone = makeClient();
  expect(await run(Effect.flip(statusOf(phone)))).toMatchObject({
    _tag: "Unauthenticated",
  });

  expect(await phone.signIn("ana@example.com")).toBe("/");

  expect(await run(statusOf(phone))).toEqual({
    _tag: "AwaitingActivation",
  });
  expect(await run(Effect.flip(write(phone, "cedo demais")))).toMatchObject({
    _tag: "Unapproved",
  });
  await expect(phone.connect()).rejects.toThrow("HTTP 403");

  const { recoveryCode } = await run(phone.api.browser.activate());

  expect(await run(statusOf(phone))).toEqual({
    _tag: "Trusted",
    recoveryCodeStored: false,
  });
  await run(
    phone.api.browser.confirmRecoveryCode({ payload: { recoveryCode } })
  );
  expect(await run(statusOf(phone))).toEqual({
    _tag: "Trusted",
    recoveryCodeStored: true,
  });
  await run(write(phone, "primeira nota"));
  const live = await phone.connect();
  expect(await live.next()).toMatchObject({
    notes: [{ body: "primeira nota" }],
  });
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
  return client;
};

it("trusts one browser when several activate at once", async () => {
  await invite("bruno@example.com");
  const clients = await Promise.all(
    Array.from({ length: 4 }, async () => {
      const client = makeClient();
      await client.signIn("bruno@example.com");
      return client;
    })
  );

  const outcomes = await Promise.all(
    clients.map((client) =>
      run(
        client.api.browser.activate().pipe(
          Effect.map(() => "activated"),
          Effect.catchTag("AlreadyActivated", () => Effect.succeed("refused"))
        )
      )
    )
  );

  expect(outcomes.toSorted()).toEqual([
    "activated",
    "refused",
    "refused",
    "refused",
  ]);
  const statuses = await Promise.all(
    clients.map((client) => run(statusOf(client)))
  );
  expect(statuses.filter(({ _tag }) => _tag === "Trusted")).toHaveLength(1);
});

it("keeps a later browser waiting without any data", async () => {
  const phone = await activated("carla@example.com");
  await run(write(phone, "segredo da Carla"));
  const laptop = makeClient();

  expect(await laptop.signIn("carla@example.com")).toBe("/");

  // Nothing about the notes, not even how many there are.
  expect(await run(laptop.api.browser.current())).toEqual({
    owner: expect.any(String),
    personal: false,
    restricted: false,
    status: { _tag: "NotAsked" },
  });
  expect(await run(Effect.flip(laptop.api.browser.activate()))).toMatchObject({
    _tag: "AlreadyActivated",
  });
  expect(await run(Effect.flip(write(laptop, "oi")))).toMatchObject({
    _tag: "Unapproved",
  });
  expect(
    await run(
      Effect.flip(
        laptop.api.browser.confirmRecoveryCode({
          payload: { recoveryCode: "AAAAA" },
        })
      )
    )
  ).toMatchObject({ _tag: "Unapproved" });
  await expect(laptop.connect()).rejects.toThrow("HTTP 403");
});

it("issues another code to the same browser until one is stored", async () => {
  await invite("davi@example.com");
  const phone = makeClient();
  await phone.signIn("davi@example.com");
  const confirm = (recoveryCode: string) =>
    phone.api.browser.confirmRecoveryCode({ payload: { recoveryCode } });

  const lost = await run(phone.api.browser.activate());
  const shown = await run(phone.api.browser.activate());

  expect(shown.recoveryCode).toMatch(CODE);
  expect(shown.recoveryCode).not.toBe(lost.recoveryCode);
  expect(await run(Effect.flip(confirm(lost.recoveryCode)))).toMatchObject({
    _tag: "RecoveryCodeReplaced",
  });
  // As someone would type it from paper.
  await run(confirm(shown.recoveryCode.toLowerCase().replaceAll("-", " ")));
  expect(await run(Effect.flip(phone.api.browser.activate()))).toMatchObject({
    _tag: "AlreadyActivated",
  });
});

it("keeps trusting the browser after its login expires", async () => {
  const phone = await activated("elisa@example.com");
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

    expect(await run(statusOf(phone))).toEqual({
      _tag: "Trusted",
      recoveryCodeStored: true,
    });
    const again = await phone.connect();
    expect(await again.next()).toMatchObject({
      notes: [{ body: "continua aqui" }],
    });
  } finally {
    vi.useRealTimers();
  }
});

it("renews the login of a browser in use", async () => {
  const phone = await activated("fabio@example.com");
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
  const phone = await activated("gil@example.com");
  const live = await phone.connect();
  await live.next();

  await run(phone.login.end());

  expect(await live.closed).toBe(4401);
  await expect(phone.connect()).rejects.toThrow("HTTP 401");
  expect(await run(phone.login.current())).toBeNull();
});

it("never shares identical notes between two people", async () => {
  const [helena, ivo] = await Promise.all([
    activated("helena@example.com"),
    activated("ivo@example.com"),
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
