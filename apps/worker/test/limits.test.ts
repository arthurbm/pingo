import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { Effect } from "effect";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hibernate, makeClient } from "./client.ts";
import type { Client } from "./work.ts";
import {
  DAY,
  enterAs,
  failure,
  HOUR,
  letIn,
  ownerOf,
  pass,
  phoneOf,
  run,
  signedIn,
  write,
} from "./work.ts";

/** A moment far from the end of a day and of a minute, for every count. */
const NOON = Date.UTC(2027, 0, 15, 12);

const deployed = { ...env };
const { address: perAddress, person } = env.LIMITS;
/** Cloudflare's own counter, once somebody made too many requests. */
const used = (who: string): RateLimit => ({
  limit: ({ key }) => Promise.resolve({ success: key !== who }),
});

beforeEach(() => {
  vi.useFakeTimers({ now: NOON, toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  Object.assign(env, deployed);
});

/** Notes with the numbers of `n`. */
const ID = "'00000000-0000-4000-8000-' || substr('00000000000' || i, -12)";
const from = (address: string) => ({
  headers: { "cf-connecting-ip": address },
});
const startSignIn = async (address: string) => {
  const answer = await makeClient().fetch("/api/auth/sign-in/social", {
    ...from(address),
    body: "{}",
    method: "POST",
  });
  return answer.status;
};
/** Leaves the counter of something as if it had been tried that often. */
const tried = (count: number) =>
  env.IDENTITY.prepare("UPDATE attempt SET count = ?1").bind(count).run();
/** Leaves an owner's database as long use would. */
const age = async (owner: string, ...statements: readonly string[]) => {
  await runInDurableObject(exports.OwnerObject.getByName(owner), (_, state) => {
    for (const statement of statements) {
      state.storage.sql.exec(statement);
    }
  });
  await hibernate(owner);
};
const refusal = (
  client: Client,
  ...change: Parameters<typeof write> extends [unknown, ...infer Rest]
    ? Rest
    : never
) =>
  run(
    write(client, ...change).pipe(
      Effect.flip,
      Effect.map((error) =>
        error._tag === "WriteRefused" ? error.reason._tag : error._tag
      )
    )
  );
const notesOf = async (client: Client) => {
  const first = await (await client.connect()).next();
  return first._tag === "Snapshot" ? first.notes : [];
};

it("opens no more accounts than the operator allows", async () => {
  const ana = await signedIn("ana@example.com");
  await run(write(ana, { body: "de antes" }));
  env.MAX_ACCOUNTS = "1";

  const bia = makeClient();
  expect(await bia.signIn("bia@example.com")).toContain(
    "/sign-in?error=accounts_full"
  );
  expect((await bia.fetch("/api/browser")).status).toBe(401);

  // Whoever has an account notices nothing, on a new browser either.
  await run(write(ana, { body: "de agora" }));
  expect(await notesOf(await enterAs("ana@example.com"))).toHaveLength(2);
});

it("limits how often one address starts a sign-in", async () => {
  expect(await startSignIn("192.0.2.1")).toBe(200);
  await tried(perAddress.signIns.most);

  expect(await startSignIn("192.0.2.1")).toBe(429);
  expect(await startSignIn("192.0.2.2")).toBe(200);
  pass(HOUR);
  expect(await startSignIn("192.0.2.1")).toBe(200);
});

it("counts everything of one IPv6 network together", async () => {
  expect(await startSignIn("2001:db8:1:2:a::1")).toBe(200);
  await tried(perAddress.signIns.most);

  expect(await startSignIn("2001:db8:1:2::ffff")).toBe(429);
  expect(await startSignIn("2001:db8:1:3::1")).toBe(200);
});

it("limits how many new people come from one address", async () => {
  const arrive = (name: string) =>
    makeClient(undefined, "192.0.2.7").signIn(`${name}@example.com`);
  expect(await arrive("caio")).toBe("/");
  await tried(perAddress.accounts.most);
  // Starting a sign-in has a count of its own.
  await env.IDENTITY.prepare("UPDATE attempt SET count = 1 WHERE until <= ?1")
    .bind(Date.now() + HOUR)
    .run();

  expect(await arrive("davi")).toContain("/sign-in?error=too_many_accounts");
  expect(await arrive("caio")).toBe("/");
  pass(DAY);
  expect(await arrive("davi")).toBe("/");
});

it("limits the requests of an address and of a person, each on its own", async () => {
  const eva = await signedIn("eva@example.com");
  const fabio = await signedIn("fabio@example.com");
  env.PERSON_REQUESTS = used(await ownerOf(eva));

  expect(await refusal(eva, { body: "texto" })).toBe("TooManyAttempts");
  await expect(eva.connect()).rejects.toThrow("HTTP 429");
  await run(write(fabio, { body: "texto" }));

  env.ADDRESS_REQUESTS = used("192.0.2.9");
  const answer = (address: string) =>
    fabio.fetch("/api/browser", from(address));
  expect((await answer("192.0.2.9")).status).toBe(429);
  expect((await answer("192.0.2.10")).status).toBe(200);
});

it("gives a page, not data, to whoever reaches the limit coming back from Google", async () => {
  const ida = makeClient(undefined, "192.0.2.11");
  const back = await ida.authorize("ida@example.com");
  env.ADDRESS_REQUESTS = used("192.0.2.11");

  const landed = await ida.follow(back);

  expect(landed.status).toBe(302);
  expect(landed.headers.get("location")).toBe(
    "/sign-in?error=too_many_requests"
  );
});

it("does not let a browser without access spend what its person may ask", async () => {
  const { phone, work } = await phoneOf("lia@example.com");
  const laptop = await letIn(phone, [work]);
  const lost = await enterAs("lia@example.com");
  await run(phone.api.browsers.endOthers());
  const counts = new Map<string, number>();
  env.PERSON_REQUESTS = {
    limit: ({ key }) => {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return Promise.resolve({ success: (counts.get(key) ?? 0) <= 5 });
    },
  };

  const answers: number[] = [];
  for (const client of [laptop, lost]) {
    for (let count = 0; count < 6; count += 1) {
      // biome-ignore lint/performance/noAwaitInLoops: the order decides which one is refused.
      answers.push((await client.fetch("/api/browser")).status);
    }
  }

  expect(answers).toEqual(
    [200, 200, 200, 200, 200, 429].concat([200, 200, 200, 200, 200, 429])
  );
  await run(write(phone, { body: "do celular" }));
});

it("says how long a limit lasts", async () => {
  const eva = await signedIn("eva@example.com");
  env.PERSON_REQUESTS = used(await ownerOf(eva));
  const wait = (effect: Effect.Effect<unknown, { readonly _tag: string }>) =>
    run(Effect.flip(effect));
  expect(await wait(write(eva, { body: "texto" }))).toMatchObject({
    seconds: 60,
  });

  const fabio = makeClient();
  await run(fabio.login.start({ payload: {} }));
  await tried(perAddress.signIns.most);
  pass(HOUR / 4);
  expect(await wait(fabio.login.start({ payload: {} }))).toMatchObject({
    _tag: "TooManyAttempts",
    seconds: 45 * 60,
  });
});

it("pauses the saves of a person who made too many in a day", async () => {
  const { family, phone, work } = await phoneOf("gabi@example.com");
  const owner = await ownerOf(phone);
  const operationId = crypto.randomUUID();
  const id = await run(
    write(phone, { body: "primeira", collection: work, operationId })
  );
  await age(owner, `UPDATE notes SET day_saves = ${person.savesPerDay - 1}`);

  // The last one, and its repetition after an answer that got lost.
  const last = { body: "última", operationId: crypto.randomUUID() };
  const second = await run(write(phone, last));
  await run(write(phone, last, second));
  expect(await refusal(phone, { body: "demais" })).toBe("Paused");
  // Taking a note away from work cannot wait for tomorrow.
  await run(
    write(phone, { baseRevision: 1, body: "primeira", collection: family }, id)
  );
  await hibernate(owner);
  expect(await refusal(phone, { body: "demais" })).toBe("Paused");
  expect(await notesOf(phone)).toHaveLength(2);

  pass(DAY);
  await run(write(phone, { body: "demais" }));
});

it("limits how many notes a person has", async () => {
  const hugo = await signedIn("hugo@example.com");
  const id = await run(write(hugo, { body: "minha" }));
  await age(
    await ownerOf(hugo),
    `WITH RECURSIVE n(i) AS (SELECT 2 UNION ALL SELECT i + 1 FROM n
        WHERE i < ${person.notes})
      INSERT INTO notes (id, revision, title, body, edited_at)
        SELECT ${ID}, 1, '', 'x', 1 FROM n`
  );

  expect(await refusal(hugo, { body: "uma a mais" })).toBe("Full");
  await run(write(hugo, { baseRevision: 1, body: "minha, maior" }, id));
});

it("limits how much text a person has, and lets them make room", async () => {
  const iris = await signedIn("iris@example.com");
  const id = await run(write(iris, { body: "ção" }));
  await age(
    await ownerOf(iris),
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n
        WHERE i < 20)
      INSERT INTO notes (id, revision, title, body, edited_at)
        SELECT ${ID}, 1, '', hex(zeroblob(${person.textBytes / 40})), 1
        FROM n`,
    "UPDATE notes SET body = substr(body, 6) WHERE id LIKE '%-000000000001'"
  );

  expect(await refusal(iris, { baseRevision: 1, body: "ções" }, id)).toBe(
    "Full"
  );
  expect(await refusal(iris, { body: "a" })).toBe("Full");
  await run(write(iris, { baseRevision: 1, body: "cão" }, id));
  await run(write(iris, { baseRevision: 2, body: "c" }, id));
  await run(write(iris, { body: "ã a" }));
  expect(await notesOf(iris)).toHaveLength(22);
});

it("makes room for the copy of a conflict once a note is erased for good", async () => {
  const joao = await signedIn("joao@example.com");
  const id = await run(write(joao, { body: "do laptop" }));
  const old = await run(write(joao, { body: "antiga" }));
  env.LIMITS = { ...env.LIMITS, person: { ...person, notes: 2 } };
  const late = { baseRevision: 5, body: "do celular", keepBoth: true };

  expect(await refusal(joao, late, id)).toBe("Full");
  // Trash still holds it, so it still counts.
  const { revision } = await run(
    joao.api.notes.changeState({
      params: { id: old },
      payload: { operationId: crypto.randomUUID(), state: "trashed" },
    })
  );
  expect(await refusal(joao, late, id)).toBe("Full");
  await run(
    joao.api.notes.erase({ payload: { notes: [{ id: old, revision }] } })
  );
  expect(await refusal(joao, late, id)).toBe("Stale");
  expect(await notesOf(joao)).toHaveLength(2);
  expect(await refusal(joao, { body: "uma a mais" })).toBe("Full");
});

it("limits how many collections a person has", async () => {
  const { phone, work } = await phoneOf("kelly@example.com");
  await age(
    await ownerOf(phone),
    `WITH RECURSIVE n(i) AS (SELECT 3 UNION ALL SELECT i + 1 FROM n
        WHERE i < ${person.collections})
      INSERT INTO collections (id, name, icon, color, created_at)
        SELECT i, 'x', 'briefcase', 'blue', 1 FROM n`
  );
  const create = (id: string) =>
    phone.api.collections.create({
      params: { id },
      payload: { color: "blue", icon: "briefcase", name: "Mais uma" },
    });

  expect(await failure(create(crypto.randomUUID()))).toBe("CollectionsFull");
  await run(create(work));
});
