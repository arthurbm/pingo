import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { fail } from "@pingo/publishing";
import { Schema } from "effect";
import { deployments, isDeployment } from "../deployments.ts";

/**
 * Takes the notes of ONE person back to a moment. Everything they changed since
 * is replaced. It only works on a deployment made with `--with-restore`.
 * docs/backup.md has the whole order.
 */
const decodeRestored = Schema.decodeUnknownSync(
  Schema.Struct({ bookmark: Schema.String, undo: Schema.String })
);
const [deployment, secretsFile, owner, how, value] = process.argv.slice(2);
if (
  !(
    isDeployment(deployment) &&
    secretsFile &&
    owner &&
    value &&
    (how === "--at" || how === "--bookmark")
  )
) {
  throw new Error(
    "Usage: pnpm restore:notes <deployment> <secrets file> <owner ID> --at <ISO time> or --bookmark <bookmark>"
  );
}
const at = how === "--at" ? new Date(value).getTime() : undefined;
if (Number.isNaN(at)) {
  throw new Error(`${value} is not a time such as 2027-01-31T12:00:00Z`);
}

const { BETTER_AUTH_SECRET: secret = "" } = parseEnv(
  readFileSync(resolve(process.env.INIT_CWD ?? ".", secretsFile), "utf8")
);
const body = JSON.stringify({
  ...(at === undefined ? { bookmark: value } : { at }),
  now: Date.now(),
  owner,
});
const response = await fetch(
  `https://${deployments[deployment].app}/api/maintenance/restore`,
  {
    body,
    headers: {
      "x-pingo-maintenance": createHmac("sha256", secret)
        .update(`maintenance:${body}`)
        .digest("hex"),
    },
    method: "POST",
  }
);
if (!response.ok) {
  fail(
    [403, 404].includes(response.status)
      ? "Nothing was restored. Deploy with --with-restore first, and use the secrets of the same deployment."
      : `Nothing was restored: HTTP ${response.status} ${await response.text()}`
  );
}
const { bookmark, undo } = decodeRestored(await response.json());
console.log(`Restored to ${bookmark}`);
console.log(`Keep this. It is the only exact way back:\n--bookmark ${undo}`);
