import type { AccessChoice, NoteWrite } from "@pingo/domain";
import { Effect } from "effect";
import { vi } from "vitest";
import { invite, mailbox, makeClient } from "./client.ts";

/** One owner's phone and work browsers, as the tests of that boundary use them. */

export const run = Effect.runPromise;
/** Runs what must fail, and returns the tag of its error. */
export const failure = <A, E extends { readonly _tag: string }>(
  effect: Effect.Effect<A, E>
) => run(Effect.map(Effect.flip(effect), ({ _tag }) => _tag));
export type Client = ReturnType<typeof makeClient>;

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;
/** What no work browser may ever receive, in any answer or event. */
export const PRIVATE = "segredo";

export const mail = mailbox();
/** Moves the clock. Give it back with `vi.useRealTimers`. */
export const pass = (millis: number) =>
  vi.useFakeTimers({ now: Date.now() + millis, toFake: ["Date"] });

export const statusOf = (client: Client) =>
  run(Effect.map(client.api.browser.current(), ({ status }) => status));

/**
 * A move waited out its hold on the phone, unless the test says how much is
 * left. See `NoteWrite`.
 */
export const write = (client: Client, change: Partial<NoteWrite>, id = "") => {
  const params = { id: id || crypto.randomUUID() };
  return Effect.as(
    client.api.notes.write({
      params,
      payload: {
        baseRevision: 0,
        body: "",
        hold: 0,
        operationId: crypto.randomUUID(),
        title: "",
        ...change,
      },
    }),
    params.id
  );
};

/** Signs in an invited person and activates their first browser. */
export const activated = async (email: string) => {
  await invite(email);
  const client = makeClient();
  await client.signIn(email);
  const { recoveryCode } = await run(client.api.browser.activate());
  await run(
    client.api.browser.confirmRecoveryCode({ payload: { recoveryCode } })
  );
  return { client, recoveryCode };
};

/** A phone with a shared-to-be and a private **Collection**. */
export const phoneOf = async (email: string) => {
  const { client: phone, recoveryCode } = await activated(email);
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
export const signInAtWork = async (email: string, client = makeClient()) => {
  await run(client.login.sendPin({ payload: { email } }));
  const { pin } = await mail.next();
  await run(client.login.signInWithPin({ payload: { email, pin } }));
  return client;
};

/** The only request that waits for this phone. */
export const requestSeenBy = async (phone: Client) => {
  const live = await phone.connect();
  const first = await live.next();
  live.close();
  const [request] = first._tag === "Snapshot" ? first.requests : [];
  if (!request) {
    throw new Error("Nobody is waiting");
  }
  return request;
};

export const decide = (phone: Client, id: string, access: AccessChoice) =>
  phone.api.browsers.approve({ params: { id }, payload: { access } });

/** A work browser that the phone lets into these **Collections**. */
export const letIn = async (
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

export const ownerOf = (client: Client) =>
  run(Effect.map(client.api.browser.current(), ({ owner }) => owner));

/** The status and the whole answer to a raw request. */
export const raw = async (client: Client, path: string, init?: RequestInit) => {
  const response = await client.fetch(path, init);
  return `${response.status} ${await response.text()}`;
};
export const put = (body: object): RequestInit => ({
  body: JSON.stringify(body),
  headers: { "content-type": "application/json" },
  method: "PUT",
});
