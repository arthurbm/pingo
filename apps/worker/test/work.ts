import type { NoteWrite, WorkAccess } from "@pingo/domain";
import { Effect } from "effect";
import { vi } from "vitest";
import { makeClient } from "./client.ts";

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

/** One more personal browser of a person. */
export const enterAs = async (email: string, client = makeClient()) => {
  await client.signIn(email);
  await run(client.api.browser.enter());
  return client;
};

/** The first browser of a person nobody saw before. */
export const signedIn = (email: string) => enterAs(email);

/** A phone with a shared-to-be and a private **Collection**. */
export const phoneOf = async (email: string) => {
  const phone = await signedIn(email);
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
  return { family, phone, work };
};

/** A browser at work asks for access. Returns what its screen shows. */
export const askAtWork = async (client: Client) => {
  const status = await run(client.work.ask());
  if (status._tag !== "Waiting") {
    throw new Error(`Not waiting: ${status._tag}`);
  }
  return status;
};

/** A work browser that the phone lets into these **Collections**. */
export const letIn = async (
  phone: Client,
  collections: WorkAccess["collections"],
  hours: WorkAccess["hours"] = 720,
  work = makeClient()
) => {
  const { id } = await askAtWork(work);
  await run(
    phone.api.browsers.approve({
      params: { id },
      payload: { collections, hours },
    })
  );
  // Its page opens, and learns whose it is.
  await run(work.api.browser.current());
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
