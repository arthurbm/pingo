import type { LiveEvent, NoteWrite, RefusalReason } from "@pingo/domain";
import { Effect } from "effect";
import { expect, it } from "vitest";
import { hibernate, makeClient } from "./client.ts";
import type { Client } from "./work.ts";
import { run } from "./work.ts";

/** Two devices of one person change the same **Note** without knowing it. */

const save = (write: Partial<NoteWrite>): NoteWrite => ({
  baseRevision: 0,
  body: "",
  keepBoth: true,
  operationId: crypto.randomUUID(),
  title: "",
  ...write,
});

const send = (client: Client, id: string, payload: NoteWrite) =>
  run(client.api.notes.write({ params: { id }, payload }));

/** What the server says to a write it does not apply. */
const refusal = (
  client: Client,
  id: string,
  payload: NoteWrite
): Promise<RefusalReason> =>
  run(
    client.api.notes.write({ params: { id }, payload }).pipe(
      Effect.flip,
      Effect.map((error) => {
        if (error._tag !== "WriteRefused") {
          throw new Error(error._tag);
        }
        return error.reason;
      })
    )
  );

/** Every **Note** a browser finds when it connects now, by its text. */
const allOf = async (client: Client) => {
  const live = await client.connect();
  const first = await live.next();
  live.close();
  return first._tag === "Snapshot"
    ? first.notes.map(({ body }) => body).sort()
    : [];
};

/** A note that the phone changed, which the laptop did not hear of. */
const conflict = async (owner: string) => {
  const phone = makeClient(owner);
  const laptop = makeClient(owner);
  const id = crypto.randomUUID();
  await send(phone, id, save({ body: "base" }));
  await send(phone, id, save({ baseRevision: 1, body: "do celular" }));
  return { id, laptop, phone };
};

it("keeps the saved version and one private copy of the other", async () => {
  const { id, laptop, phone } = await conflict("dois");
  const live = await phone.connect();
  await live.next();
  const collection = crypto.randomUUID();
  const write = save({
    baseRevision: 1,
    body: "do computador",
    collection,
    title: "Meu",
  });

  const answer = await refusal(laptop, id, write);

  expect(answer).toMatchObject({
    _tag: "Stale",
    copy: {
      body: "do computador",
      collection: null,
      revision: 1,
      title: "Meu",
    },
    current: { body: "do celular", id, revision: 2 },
  });
  // The other device hears of the copy like of any new note.
  const heard: LiveEvent = await live.next();
  expect(heard).toEqual({
    _tag: "NoteWritten",
    note: answer._tag === "Stale" ? answer.copy : undefined,
  });

  // Nobody heard the answer, so the laptop asks again, and again.
  await hibernate("dois");
  expect(await refusal(laptop, id, write)).toEqual(answer);
  await Promise.all([refusal(laptop, id, write), refusal(laptop, id, write)]);
  expect(await allOf(phone)).toEqual(["do celular", "do computador"]);
});

it("creates no copy of a text that is already there, or of none", async () => {
  const { id, laptop, phone } = await conflict("iguais");

  const same = save({ baseRevision: 1, body: "do celular" });
  expect(await refusal(laptop, id, same)).toMatchObject({ copy: null });
  const cleared = save({ baseRevision: 1, body: " \n" });
  expect(await refusal(laptop, id, cleared)).toMatchObject({ copy: null });

  expect(await allOf(phone)).toEqual(["do celular"]);
});

it("goes on with a copy that another device changed before the retry", async () => {
  const { id, laptop, phone } = await conflict("retomada");
  const write = save({ baseRevision: 1, body: "do computador" });
  const first = await refusal(laptop, id, write);
  const copy = first._tag === "Stale" ? first.copy : null;
  await send(
    phone,
    copy?.id ?? "",
    save({ baseRevision: 1, body: "do computador, revisto" })
  );

  expect(await refusal(laptop, id, write)).toMatchObject({
    copy: { body: "do computador, revisto", id: copy?.id, revision: 2 },
  });
  expect(await allOf(phone)).toEqual(["do celular", "do computador, revisto"]);
});

it("keeps every text of several devices that write at once", async () => {
  const { id, laptop, phone } = await conflict("juntos");
  const texts = ["a", "b", "c", "d"];

  await Promise.all(
    texts.map((body) => refusal(laptop, id, save({ baseRevision: 1, body })))
  );

  expect(await allOf(phone)).toEqual(["a", "b", "c", "d", "do celular"]);
});

it("makes no copy for who does not ask for one", async () => {
  const { id, laptop, phone } = await conflict("mudanca");
  // An app from before copies keeps the text by itself, and a change of
  // destination has no text of its own.
  const { keepBoth: _, ...write } = save({ baseRevision: 1, body: "base" });

  const answer = await refusal(laptop, id, write);

  expect(answer).toMatchObject({ _tag: "Stale", current: { revision: 2 } });
  expect(answer).not.toHaveProperty("copy");
  expect(await allOf(phone)).toEqual(["do celular"]);
});
