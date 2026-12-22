import { runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { LIVE_PATH } from "@pingo/domain";
import { expect, it } from "vitest";
import { hibernate, ORIGIN } from "./client.ts";
import { ownerOf, put, raw, run, signedIn, statusOf, write } from "./work.ts";

/**
 * For some seconds after a deployment, a Worker of one version can reach an
 * object of the other. A page takes a 503 for no connection: it keeps its text
 * and tries again.
 */

it("does nothing in the object for a Worker of another version", async () => {
  const phone = await signedIn("ana@example.com");
  const object = exports.OwnerObject.getByName(await ownerOf(phone));
  const [browser] = await run(phone.api.browsers.list());
  /** As the Worker before ADR 0009, which lets a browser add what it wants. */
  const ask = async (path: string, init: RequestInit = {}) => {
    const answer = await object.fetch(`${ORIGIN}${path}`, {
      ...init,
      headers: {
        ...init.headers,
        "x-pingo-login-expiry": "9999999999999",
        "x-pingo-login-start": "9999999999998",
        "x-pingo-session": browser?.id ?? "",
      },
    });
    return answer.status;
  };

  expect(await ask("/api/browser")).toBe(503);
  expect(await ask("/api/browser/entry", { method: "POST" })).toBe(503);
  expect(await ask(LIVE_PATH, { headers: { upgrade: "websocket" } })).toBe(503);
  expect(await ask("/api/account", { method: "DELETE" })).toBe(503);
  expect(await statusOf(phone)).toMatchObject({ _tag: "Trusted" });
});

it("trusts no answer of an object of another version", async () => {
  const phone = await signedIn("bia@example.com");
  const owner = await ownerOf(phone);
  await runInDurableObject(
    exports.OwnerObject.getByName(owner),
    (object: { fetch: (request: Request) => Promise<Response> }) => {
      const answer = object.fetch.bind(object);
      object.fetch = async (request) => {
        const { body, status, webSocket } = await answer(request);
        return new Response(body, { status, webSocket });
      };
    }
  );
  const path = `/api/notes/${crypto.randomUUID()}`;
  const note = put({
    baseRevision: 0,
    body: "uma vez só",
    collection: null,
    hold: 5000,
    operationId: crypto.randomUUID(),
    title: "",
  });

  expect(await raw(phone, "/api/browser")).toBe("503 ");
  await expect(phone.connect()).rejects.toThrow("HTTP 503");
  expect(await raw(phone, path, note)).toBe("503 ");

  // The object is of this version now, and the page sends the same again.
  await hibernate(owner);
  expect(await raw(phone, path, note)).toContain('"revision":1');
  await run(write(phone, { body: "outra" }));
  expect(await (await phone.connect()).next()).toMatchObject({
    notes: [{}, {}],
  });
});
