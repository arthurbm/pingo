import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { hibernate } from "./client.ts";
import type { Client } from "./work.ts";
import {
  failure,
  letIn,
  ownerOf,
  PRIVATE,
  phoneOf,
  raw,
  run,
  signedIn,
  write,
} from "./work.ts";

const PATH = "/api/export";
const put = (client: Client, id: string, state: "archived" | "trashed") =>
  run(
    client.api.notes.changeState({
      params: { id },
      payload: { operationId: crypto.randomUUID(), state },
    })
  );

it("gives a personal browser all of its notes, and Trash only if asked", async () => {
  const { phone, work } = await phoneOf("ana@example.com");
  const body = "  \r\n# Título\n\n\tcódigo `x`  \n👩‍💻 #123 @ana\n\n";
  const kept = await run(
    write(phone, { body, collection: work, title: " a " })
  );
  const archived = await run(write(phone, { body: "antiga" }));
  const trashed = await run(write(phone, { body: "excluída" }));
  await run(
    phone.api.notes.label({
      params: { id: kept },
      payload: {
        add: ["prompts"],
        operationId: crypto.randomUUID(),
        remove: [],
      },
    })
  );
  await run(
    phone.api.notes.pin({
      params: { id: kept },
      payload: { after: null, before: null },
    })
  );
  await put(phone, archived, "archived");
  await put(phone, trashed, "trashed");

  const plain = await run(phone.api.export.all({ query: {} }));

  expect(plain).toMatchObject({
    collections: [{ name: "Trabalho" }, { name: `${PRIVATE} da família` }],
    labels: ["prompts"],
    pins: [kept],
    trash: [],
  });
  expect(plain.notes.find(({ id }) => id === kept)).toMatchObject({
    body,
    collection: work,
    labels: ["prompts"],
    title: " a ",
  });
  expect(plain.notes.find(({ id }) => id === archived)).toMatchObject({
    archived: true,
  });
  expect(plain.notes).toHaveLength(2);
  const all = await run(phone.api.export.all({ query: { trash: "true" } }));
  expect(all.trash).toMatchObject([{ body: "excluída", id: trashed }]);
});

it("refuses every work browser, whatever it may see", async () => {
  const { family, phone, work } = await phoneOf("bia@example.com");
  await run(write(phone, { body: PRIVATE, collection: work }));
  const atWork = await letIn(phone, [work, family]);

  expect(await failure(atWork.api.export.all({ query: {} }))).toBe(
    "Unapproved"
  );
  expect(await raw(atWork, `${PATH}?trash=true`)).toBe(
    '403 {"_tag":"Unapproved"}'
  );
  await run(phone.api.browsers.endOthers());
  expect(await raw(atWork, PATH)).toBe('403 {"_tag":"Unapproved"}');
});

it("exports as many notes and as much text as a person may have", async () => {
  const phone = await signedIn("caio@example.com");
  const owner = await ownerOf(phone);
  const { notes, textBytes } = env.LIMITS.person;
  await runInDurableObject(
    exports.OwnerObject.getByName(owner),
    (_, { storage }) => {
      storage.sql.exec(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
          INSERT INTO notes (id, revision, title, body, edited_at)
          SELECT '00000000-0000-4000-8000-' || substr('00000000000' || i, -12),
            1, '', hex(zeroblob(?)), 1 FROM n`,
        notes,
        textBytes / notes / 2
      );
    }
  );
  await hibernate(owner);

  const all = await run(phone.api.export.all({ query: {} }));

  expect(all.notes).toHaveLength(notes);
});
