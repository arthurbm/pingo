import { env } from "cloudflare:workers";
import type { NoteLabelChange } from "@pingo/domain";
import { Effect } from "effect";
import { afterEach, expect, it } from "vitest";
import type { Client } from "./work.ts";
import {
  enterAs,
  failure,
  letIn,
  PRIVATE,
  phoneOf,
  put,
  raw,
  run,
  write,
} from "./work.ts";

const deployed = { ...env };
afterEach(() => {
  Object.assign(env, deployed);
});

const operation = () => crypto.randomUUID();
const change = (what: Partial<NoteLabelChange>): NoteLabelChange => ({
  add: [],
  operationId: operation(),
  remove: [],
  ...what,
});
const label = (client: Client, id: string, what: Partial<NoteLabelChange>) =>
  client.api.notes.label({ params: { id }, payload: change(what) });
const rename = (client: Client, from: string, to: string) =>
  client.api.labels.rename({ payload: { from, to } });
const remove = (client: Client, name: string) =>
  client.api.labels.remove({ payload: { name } });

/** An open connection, and what its snapshot said. */
const open = async (client: Client) => {
  const live = await client.connect();
  const first = await live.next();
  if (first._tag !== "Snapshot") {
    throw new Error(first._tag);
  }
  return { first, live };
};
/** The Labels of each Note a browser finds now, and the ones there are. */
const found = async (client: Client) => {
  const { first, live } = await open(client);
  live.close();
  return {
    all: first.labels,
    notes: Object.fromEntries(
      first.notes.map(({ body, labels = [] }) => [body, labels])
    ),
  };
};
/** The whole answer, without what is another each time. */
const shape = (answer: string) =>
  answer.replaceAll(/[\da-f]{8}-[\da-f-]{27}|\d{13}/gu, "·");

it("reuses a label, whatever its case, and keeps what each browser adds", async () => {
  const { phone } = await phoneOf("ana@example.com");
  const laptop = await enterAs("ana@example.com");
  const one = await run(write(phone, { body: "um" }));
  const two = await run(write(phone, { body: "dois" }));
  const { live } = await open(laptop);

  const labelled = await run(label(phone, one, { add: ["Prompt", "ideias"] }));

  expect(labelled).toMatchObject({ labels: ["ideias", "Prompt"], revision: 2 });
  expect(await live.next()).toMatchObject({
    labels: { all: ["ideias", "Prompt"] },
  });
  expect(await live.next()).toEqual({ _tag: "NoteWritten", note: labelled });
  await run(label(laptop, two, { add: ["PROMPT", "avó", "avô"] }));
  await run(label(laptop, one, { add: ["casa"], remove: ["Ideias"] }));

  // A text written before anyone heard of the labels is no conflict.
  await run(
    write(phone, { baseRevision: 1, body: "um, e mais", keepBoth: true }, one)
  );
  expect(await found(phone)).toEqual({
    all: ["avó", "avô", "casa", "ideias", "Prompt"],
    notes: { dois: ["avó", "avô", "Prompt"], "um, e mais": ["casa", "Prompt"] },
  });
});

it("undoes nothing with a late retry, and takes 20 labels at most", async () => {
  const { phone } = await phoneOf("bia@example.com");
  const id = await run(write(phone, { body: "um" }));
  const late = change({ add: ["volta"] });
  const send = () =>
    run(phone.api.notes.label({ params: { id }, payload: late }));
  await send();
  await run(label(phone, id, { remove: ["volta"] }));

  expect(await send()).toMatchObject({ revision: 3 });

  const twenty = Array.from({ length: 20 }, (_, index) => `n${index}`);
  await run(label(phone, id, { add: twenty }));
  expect(
    await run(Effect.flip(label(phone, id, { add: ["mais uma"] })))
  ).toMatchObject({ reason: { _tag: "LabelsFull" } });
  const { all, notes } = await found(phone);
  expect(notes.um).toHaveLength(20);
  expect(all).not.toContain("mais uma");
});

it("renames and deletes a label for everyone who sees it, and keeps the notes", async () => {
  const { phone, work } = await phoneOf("caio@example.com");
  const atWork = await letIn(phone, [work]);
  const id = await run(write(phone, { body: "ata", collection: work }));
  await run(label(phone, id, { add: ["cliente", "prazo"] }));
  const [mine, theirs] = await Promise.all([open(phone), open(atWork)]);

  await run(rename(phone, "Cliente", "Parceiro"));

  const renamed = { from: "cliente", to: "Parceiro" };
  expect(await mine.live.next()).toMatchObject({
    labels: { all: ["Parceiro", "prazo"], renamed },
  });
  expect(await theirs.live.next()).toMatchObject({ labels: { renamed } });
  expect(await failure(rename(phone, "cliente", "outra"))).toBe("LabelGone");
  expect(await failure(rename(phone, "prazo", "PARCEIRO"))).toBe("LabelTaken");

  await run(remove(phone, "Prazo"));
  await run(remove(phone, "Prazo"));

  expect(await mine.live.next()).toMatchObject({
    labels: { all: ["Parceiro"], removed: "prazo" },
  });
  expect(await theirs.live.next()).toMatchObject({
    labels: { removed: "prazo" },
  });
  expect((await found(atWork)).notes).toEqual({ ata: ["Parceiro"] });
  // One with the same name later is another one.
  const other = await run(write(phone, { body: "outra" }));
  await run(label(phone, other, { add: ["prazo"] }));
  expect((await found(phone)).notes).toEqual({
    ata: ["Parceiro"],
    outra: ["prazo"],
  });
});

it("never tells work of a label that only a hidden note has", async () => {
  const { family, phone, work } = await phoneOf("davi@example.com");
  const atWork = await letIn(phone, [work]);
  const other = await letIn(phone, [work]);
  const inbox = await run(write(phone, { body: "privada" }));
  const home = await run(write(phone, { body: "casa", collection: family }));
  const seen = await run(write(phone, { body: "ata", collection: work }));
  const twin = await run(write(phone, { body: "ata", collection: work }));
  await run(label(phone, inbox, { add: [`${PRIVATE} um`, `${PRIVATE} dois`] }));
  await run(label(phone, home, { add: [`${PRIVATE} um`] }));
  const [mine, theirs] = await Promise.all([open(atWork), open(other)]);
  expect(mine.first).not.toHaveProperty("labels");

  // Its name, in other letters, and one that nobody ever used.
  const [taken, unused] = await Promise.all(
    [
      [seen, "SEGREDO UM"],
      [twin, "NOVIDADE U"],
    ].map(async ([id = "", name = ""]) => {
      const answer = await raw(
        atWork,
        `/api/notes/${id}/labels`,
        put(change({ add: [name] }))
      );
      return shape(answer).replace(name, "nome");
    })
  );

  expect(taken).toBe(unused);
  expect(taken).toContain('"labels":["nome"]');
  // The owner has one label, as they last wrote it.
  expect(await found(phone)).toMatchObject({
    all: ["NOVIDADE U", `${PRIVATE} dois`, "SEGREDO UM"],
    notes: { casa: ["SEGREDO UM"] },
  });
  // Each browser at work heard the same of both.
  const heard = (count: number) =>
    Promise.all(
      [mine, theirs].flatMap(({ live }) =>
        Array.from({ length: count }, () => live.next())
      )
    );
  expect((await heard(2)).map(({ _tag }) => _tag)).toEqual(
    Array.from({ length: 4 }, () => "NoteWritten")
  );

  // What the owner does later with a hidden one stays with them.
  await run(rename(phone, `${PRIVATE} dois`, `${PRIVATE} três`));
  await run(remove(phone, `${PRIVATE} três`));
  await run(label(phone, inbox, { add: [`${PRIVATE} quatro`] }));
  // And with one that work made too, it is as with any other.
  await run(rename(phone, "Segredo um", "Comum"));
  const renamed = { from: "SEGREDO UM", to: "Comum" };
  expect(await heard(1)).toMatchObject([
    { labels: { renamed } },
    { labels: { renamed } },
  ]);
  await run(remove(phone, "Comum"));
  await run(remove(phone, "Novidade u"));
  const [one, two, ...others] = (await heard(2)).map((event) =>
    shape(JSON.stringify(event)).replace("NOVIDADE U", "Comum")
  );
  expect(two).toBe(one);
  expect(others).toEqual([one, two]);
  const frames = [...mine.live.raw, ...theirs.live.raw].join("");
  expect(frames).not.toContain(PRIVATE);
});

it("answers work the same about every label and note out of its reach", async () => {
  const { phone, work } = await phoneOf("eva@example.com");
  const atWork = await letIn(phone, [work]);
  const hidden = await run(write(phone, { body: "privada" }));
  const seen = await run(write(phone, { body: "ata", collection: work }));
  await run(label(phone, hidden, { add: [PRIVATE] }));
  const send = (path: string, body: object, method = "POST") =>
    raw(atWork, path, { ...put(body), method });

  // It decides nothing about labels as such, so it cannot ask with a guess.
  const decisions = await Promise.all(
    [PRIVATE, "nenhuma"].flatMap((name) => [
      send("/api/labels/remove", { name }),
      send("/api/labels/rename", { from: name, to: "x" }),
      send("/api/labels/rename", { from: "x", to: name }),
    ])
  );
  expect(new Set(decisions)).toEqual(new Set(['403 {"_tag":"Unapproved"}']));
  const notes = await Promise.all(
    [hidden, crypto.randomUUID()].map((id) =>
      send(`/api/notes/${id}/labels`, change({ add: ["x"] }), "PUT")
    )
  );
  expect(new Set(notes)).toEqual(
    new Set(['409 {"_tag":"WriteRefused","reason":{"_tag":"NotFound"}}'])
  );

  // At the owner's limit, a hidden name has no room either.
  const { LIMITS } = env;
  Object.assign(env, {
    LIMITS: { ...LIMITS, person: { ...LIMITS.person, labels: 1 } },
  });
  const full = await Promise.all(
    [PRIVATE, "nenhuma"].map((name) =>
      send(`/api/notes/${seen}/labels`, change({ add: [name] }), "PUT")
    )
  );
  expect(new Set(full)).toEqual(
    new Set(['409 {"_tag":"WriteRefused","reason":{"_tag":"LabelsFull"}}'])
  );
  expect(await found(atWork)).toEqual({ all: undefined, notes: { ata: [] } });
});

it("keeps labels through Trash, a conflict and another Collection", async () => {
  const { phone, work } = await phoneOf("fabio@example.com");
  const atWork = await letIn(phone, [work]);
  const id = await run(write(phone, { body: "ata" }));
  await run(label(phone, id, { add: ["prazo"] }));

  // It shows at work now, and its labels with it.
  await run(
    write(phone, { baseRevision: 2, body: "ata", collection: work }, id)
  );
  expect((await found(atWork)).notes).toEqual({ ata: ["prazo"] });
  await failure(
    write(phone, { baseRevision: 1, body: "minha", keepBoth: true }, id)
  );
  expect((await found(phone)).notes).toEqual({
    ata: ["prazo"],
    minha: ["prazo"],
  });
  for (const state of ["trashed", "active"] as const) {
    // biome-ignore lint/performance/noAwaitInLoops: the order matters.
    await run(
      phone.api.notes.changeState({
        params: { id },
        payload: { operationId: operation(), state },
      })
    );
  }
  expect((await found(phone)).notes.ata).toEqual(["prazo"]);
});
