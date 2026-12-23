import { LIVE_PATH, OWNER_HEADER } from "@pingo/domain";
import { Effect } from "effect";
import { expect, it } from "vitest";
import { makeClient } from "./client.ts";
import {
  enterAs,
  failure,
  letIn,
  ownerOf,
  phoneOf,
  raw,
  signedIn,
  statusOf,
} from "./work.ts";

const run = Effect.runPromise;
const SIGNED_OUT = /^401/u;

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
  const duda = makeClient("duda-next");
  // A socket names it in its address, because it cannot carry headers.
  duda.dropOwner();
  const response = await duda.fetch(`${LIVE_PATH}?owner=duda-before`, {
    headers: { upgrade: "websocket" },
  });

  expect(response.status).toBe(401);
  expect(response.webSocket).toBeNull();
});

it("changes nothing of whoever signed in since the page opened", async () => {
  const { phone: tablet, work } = await phoneOf("ana@example.com");
  const ana = { headers: { [OWNER_HEADER]: await ownerOf(tablet) } };
  // Another window of the same browser.
  await enterAs("bruno@example.com", tablet);
  const { id } = await run(makeClient().work.ask()).then((status) =>
    status._tag === "Waiting" ? status : { id: "" }
  );
  const laptop = await enterAs("bruno@example.com");
  const [other] = (await run(tablet.api.browsers.list())).filter(
    ({ current }) => !current
  );
  const send = (method: string, path: string, body?: object) =>
    raw(tablet, path, {
      body: body ? JSON.stringify(body) : null,
      headers: { ...ana.headers, "content-type": "application/json" },
      method,
    });

  const answers = [
    await send("DELETE", "/api/account"),
    await send("DELETE", `/api/browsers/${other?.id}`),
    await send("POST", "/api/browsers/end-others"),
    await send("POST", "/api/browsers/arrivals/seen", { until: Date.now() }),
    await send("POST", `/api/browsers/requests/${id}/refusal`),
    await send("POST", `/api/browsers/requests/${id}/approval`, {
      collections: [work],
      hours: 8,
    }),
    await send("PUT", `/api/collections/${crypto.randomUUID()}`, {
      color: "blue",
      icon: "briefcase",
      name: "da Ana",
    }),
    await send("POST", "/api/auth/sign-out"),
  ];

  for (const answer of answers) {
    expect(answer).toMatch(SIGNED_OUT);
  }
  expect(await statusOf(tablet)).toMatchObject({ _tag: "Trusted" });
  expect(await statusOf(laptop)).toMatchObject({ _tag: "Trusted" });
  const opened = await (await tablet.connect()).next();
  expect(opened).toMatchObject({
    arrivals: [{ id: other?.id }],
    collections: [],
  });
  await run(tablet.api.browsers.request({ params: { id } }));
});

it("refuses a page that does not say whose it is, except to come and go", async () => {
  const { phone, work } = await phoneOf("caio@example.com");
  const laptop = await letIn(phone, [work]);
  phone.dropOwner();

  expect(await failure(phone.api.account.delete())).toBe("Unauthenticated");
  expect(await failure(phone.api.browsers.endOthers())).toBe("Unauthenticated");
  await expect(phone.connect()).rejects.toThrow("HTTP 401");
  expect(await statusOf(laptop)).toMatchObject({ _tag: "Restricted" });

  // It is how a page learns that, and how an app from before this signs out.
  await run(phone.api.browser.enter());
  phone.dropOwner();
  await run(phone.login.end());
  expect(await failure(phone.api.browser.current())).toBe("Unauthenticated");
  const again = await signedIn("caio@example.com");
  expect(await run(again.api.browsers.list())).toHaveLength(2);
});
