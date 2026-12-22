import { buildPages, pack, run } from "./build.ts";

/**
 * Builds the pages once and checks both deployments, without credentials or
 * uploads.
 */
buildPages();
for (const deployment of ["development", "production"] as const) {
  pack(deployment);
  run("cf", "deploy", "--prebuilt", "--mode", deployment, "--dry-run");
}
