import { runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import type { NoteWrite } from "@pingo/domain";
import { Effect } from "effect";
import { expect, it } from "vitest";
import { hibernate, rewind } from "./client.ts";
import type { Client } from "./work.ts";
import { enterAs, ownerOf, run, signedIn } from "./work.ts";

/**
 * A browser repeats its last save of a note until it hears an answer, however
 * long that takes. The server remembers enough to answer it, and no more.
 */

const save = (baseRevision: number, body: string): NoteWrite => ({
  baseRevision,
  body,
  keepBoth: true,
  operationId: crypto.randomUUID(),
  title: "",
});
const send = (client: Client, id: string, payload: NoteWrite) =>
  client.api.notes.write({ params: { id }, payload });
const refused = (client: Client, id: string, payload: NoteWrite) =>
  run(
    Effect.map(Effect.flip(send(client, id, payload)), (error) =>
      error._tag === "WriteRefused" ? error.reason : error
    )
  );
/** Saves one text after another, as somebody who writes for long. */
const goOn = async (
  client: Client,
  id: string,
  from: number,
  saves: number
) => {
  for (let revision = from; revision < from + saves; revision += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: each is based on the one before.
    await run(send(client, id, save(revision, `texto ${revision}`)));
  }
};
const everything = async (client: Client) => {
  const live = await client.connect();
  const first = await live.next();
  live.close();
  return first._tag === "Snapshot"
    ? [...first.notes, ...(first.trash ?? [])].map(({ body }) => body)
    : [];
};
const erase = async (client: Client, id: string) => {
  const { revision } = await run(
    client.api.notes.changeState({
      params: { id },
      payload: { operationId: crypto.randomUUID(), state: "trashed" },
    })
  );
  await run(client.api.notes.erase({ payload: { notes: [{ id, revision }] } }));
};

it("knows the last save of a phone that comes back after many others", async () => {
  const phone = await signedIn("ana@example.com");
  const laptop = await enterAs("ana@example.com");
  const id = crypto.randomUUID();
  const lost = save(0, "ditado no túnel");
  const receipt = await run(send(phone, id, lost));
  await goOn(laptop, id, 1, 60);

  expect(await run(send(phone, id, lost))).toEqual(receipt);

  expect(await everything(phone)).toEqual(["texto 60"]);
  await erase(laptop, id);
  expect(await refused(phone, id, lost)).toEqual({
    _tag: "NotFound",
    copy: null,
  });
  expect(await everything(phone)).toEqual([]);
});

it("takes no more room for a note that is saved again and again", async () => {
  const phone = await signedIn("bia@example.com");
  const object = exports.OwnerObject.getByName(await ownerOf(phone));
  const size = () =>
    runInDurableObject(object, (_, { storage }) => storage.sql.databaseSize);
  const id = crypto.randomUUID();
  await goOn(phone, id, 0, 22);
  const before = await size();

  await goOn(phone, id, 22, 80);

  expect(await size()).toBe(before);
});

it("still knows the saves from before it stopped keeping all of them", async () => {
  const phone = await signedIn("caio@example.com");
  const [kept, erased] = [crypto.randomUUID(), crypto.randomUUID()];
  const [first, second] = [save(0, "guardada"), save(0, "apagada")];
  await run(send(phone, kept, first));
  await run(send(phone, erased, second));
  await erase(phone, erased);
  const owner = await ownerOf(phone);
  await rewind(
    owner,
    12,
    [
      { id: kept, ...first },
      { id: erased, ...second },
    ].map(
      ({ id, operationId }) =>
        `INSERT INTO note_writes (note_id, operation_id, revision, edited_at)
          VALUES ('${id}', '${operationId}', 1, 5)`
    )
  );

  expect(await run(send(phone, kept, first))).toEqual({
    editedAt: 5,
    revision: 1,
  });
  expect(await refused(phone, erased, second)).toMatchObject({ copy: null });
  await hibernate(owner);
  await erase(phone, kept);
  expect(await refused(phone, kept, first)).toMatchObject({ copy: null });
  expect(await everything(phone)).toEqual([]);
});
