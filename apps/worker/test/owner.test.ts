import { LIVE_PATH, OWNER_HEADER } from "@pingo/domain";
import { Effect } from "effect";
import { expect, it } from "vitest";
import { makeClient } from "./client.ts";

const run = Effect.runPromise;

const write = (body: string) =>
  JSON.stringify({
    baseRevision: 0,
    body,
    operationId: crypto.randomUUID(),
    title: "",
  });

it("tells a browser whose it is and whether it may keep notes", async () => {
  expect(await run(makeClient("lia").api.browser.current())).toEqual({
    owner: "lia",
    personal: true,
    restricted: false,
    status: { _tag: "Trusted", recoveryCodeStored: true },
  });
});

it("tells nothing to a browser without an identity", async () => {
  const response = await makeClient().fetch("/api/browser");

  expect(response.status).toBe(401);
});

it("refuses text kept for another owner than the one signed in", async () => {
  const caio = makeClient("caio-next");
  const send = (owner: string) =>
    caio.fetch(`/api/notes/${crypto.randomUUID()}`, {
      body: write(`de ${owner}`),
      headers: { "content-type": "application/json", [OWNER_HEADER]: owner },
      method: "PUT",
    });

  expect((await send("bia-before")).status).toBe(401);
  expect((await send("caio-next")).status).toBe(200);

  const live = await caio.connect();
  expect(await live.next()).toMatchObject({
    _tag: "Snapshot",
    notes: [{ body: "de caio-next" }],
  });
});

it("opens no live connection for another owner than the one signed in", async () => {
  const response = await makeClient("duda-next").fetch(
    `${LIVE_PATH}?owner=duda-before`,
    { headers: { upgrade: "websocket" } }
  );

  expect(response.status).toBe(401);
  expect(response.webSocket).toBeNull();
});
