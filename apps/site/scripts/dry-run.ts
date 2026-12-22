import { readFileSync } from "node:fs";
import { deployments } from "../deployments.ts";
import { pack, run, SITE } from "./build.ts";

/** What `cf deploy --prebuilt` would send. */
interface Built {
  readonly domains?: readonly string[];
  readonly name?: string;
  readonly previewUrls?: boolean;
  readonly workersDev?: boolean;
}

const BUILT = `${SITE}.cloudflare/output/v1/workers/default/worker.config.json`;

/**
 * Builds the pages once and checks both deployments, without credentials or
 * uploads. A deployment with the settings of the other must not get this far.
 */
run("astro", "build");
for (const mode of ["development", "production"] as const) {
  pack(mode);
  const built = JSON.parse(readFileSync(BUILT, "utf8")) as Built;
  const { domains, name } = deployments[mode];
  if (
    built.name !== name ||
    built.domains?.join() !== domains.join() ||
    built.previewUrls !== false ||
    built.workersDev !== false
  ) {
    throw new Error(`The ${mode} build does not have the settings of ${mode}`);
  }
  run("cf", "deploy", "--prebuilt", "--mode", mode, "--dry-run");
}
