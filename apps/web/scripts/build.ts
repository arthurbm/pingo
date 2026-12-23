import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Deployment } from "../deployments.ts";
import { deployments } from "../deployments.ts";
import { deploymentCalled, run, WEB } from "./cf.ts";

/** What `cf deploy --prebuilt` would send. */
export const OUTPUT = join(WEB, ".cloudflare/output/v1/workers/default");

/** Traces of the code that only the local server and the tests may use. */
const LOCAL_ONLY = [
  "pingo-dev-owner",
  "trustDevelopment",
  "emulated-client",
  "emulated-google",
  "@emulators/",
  "worker/src/dev/",
  "motion-gallery/",
];

/** What only a deployment that restores somebody's notes may contain. */
const RESTORE = "/api/maintenance/restore";

/** What a Worker that signs in through the real Google always contains. */
const REQUIRED = [
  "https://accounts.google.com/o/oauth2/v2/auth",
  "https://oauth2.googleapis.com/token",
];

/**
 * Builds a deployment and checks what it would upload. The build itself refuses
 * local-only modules (vite.config.ts). This looks at the result, so a mistake
 * there is still caught.
 */
export const build = (deployment: Deployment, withRestore = false) => {
  // vite.config.ts reads it.
  process.env.PINGO_WITH_RESTORE = withRestore ? "1" : "";
  run("deploy", "--dry-run", "--mode", deployment);

  // Source maps list every module that went in, so they are searched too.
  const files = globSync("**/*.{js,map,html,json}", { cwd: OUTPUT }).map(
    (file) => ({ file, text: readFileSync(join(OUTPUT, file), "utf8") })
  );
  for (const { file, text } of files) {
    const found = LOCAL_ONLY.find((trace) => text.includes(trace));
    if (found) {
      throw new Error(`The ${deployment} build contains "${found}" in ${file}`);
    }
  }
  const worker = files
    .filter(({ file }) => file.startsWith("bundle/") && file.endsWith(".js"))
    .map(({ text }) => text)
    .join("\n");
  const missing = REQUIRED.find((address) => !worker.includes(address));
  if (missing) {
    throw new Error(`The ${deployment} Worker does not contain ${missing}`);
  }

  if (worker.includes(RESTORE) !== withRestore) {
    throw new Error(
      withRestore
        ? "The build cannot restore notes"
        : `The ${deployment} build can restore notes, and nobody asked for it`
    );
  }

  if (!files.some(({ file }) => file === "assets/sw.js")) {
    throw new Error(`The ${deployment} build cannot open offline`);
  }

  const config = JSON.parse(
    readFileSync(join(OUTPUT, "worker.config.json"), "utf8")
  );
  const { app, database, domains, name } = deployments[deployment];
  const isRight =
    config.name === name &&
    config.domains.join() === domains.join() &&
    config.workersDev === false &&
    config.previewUrls === false &&
    config.env.APP_ORIGIN.value === `https://${app}` &&
    config.env.IDENTITY.name === database &&
    ["BETTER_AUTH_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"].every(
      (secret) => config.env[secret].type === "secret"
    );
  if (!isRight) {
    throw new Error(`The ${deployment} build has the settings of another one`);
  }
};

if (import.meta.main) {
  build(deploymentCalled(process.argv[2]));
}
