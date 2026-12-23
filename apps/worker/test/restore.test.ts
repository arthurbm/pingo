import { expect, it } from "vitest";
import { keyedHash } from "../src/keyed-hash.ts";
import restore from "../src/restore/index.ts";
import { ORIGIN } from "./client.ts";

const ask = async (body: object, proof?: string) => {
  const text = JSON.stringify(body);
  const response = await restore.fetch(
    new Request(`${ORIGIN}/api/maintenance/restore`, {
      body: text,
      headers: {
        "x-pingo-maintenance": proof ?? (await keyedHash("maintenance", text)),
      },
      method: "POST",
    }) as Parameters<typeof restore.fetch>[0]
  );
  return response.status;
};

it("restores nothing for somebody without the deployment's secret, or later", async () => {
  const wanted = { at: 1, now: Date.now(), owner: "ana" };

  expect(await ask(wanted, "")).toBe(404);
  expect(await ask(wanted, await keyedHash("attempt", "x"))).toBe(404);
  expect(await ask({ ...wanted, now: Date.now() - 6 * 60_000 })).toBe(404);
  // It replaces every note of a person, so it takes nothing half right.
  expect(await ask({ now: Date.now(), owner: "ana" })).toBe(404);
  expect(await ask({ ...wanted, at: "yesterday" })).toBe(404);
  expect(await ask({ ...wanted, owner: 1 })).toBe(404);
  // What it does then only exists in a deployed object. See docs/backup.md.
});
