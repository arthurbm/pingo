import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** Names only the local development identity uses. See identity.ts. */
const DEVELOPMENT_IDENTITY = "pingo-dev-owner";
const BUNDLE = ".cloudflare/output/v1/workers/default/bundle/index.js";

/**
 * Builds and validates both deployments without credentials or uploads, and
 * refuses a Worker that could accept the development identity.
 */
for (const mode of ["development", "production"]) {
  execFileSync("cf", ["deploy", "--dry-run", "--mode", mode], {
    stdio: "inherit",
  });
  if (readFileSync(BUNDLE, "utf8").includes(DEVELOPMENT_IDENTITY)) {
    throw new Error(`The ${mode} Worker contains the development identity`);
  }
}
