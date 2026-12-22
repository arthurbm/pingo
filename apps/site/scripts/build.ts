import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Deployment } from "../deployments.ts";
import { deployments } from "../deployments.ts";

/** The folder with every configuration, where each command runs. */
export const SITE = fileURLToPath(new URL("..", import.meta.url));

export const run = (command: string, ...args: readonly string[]) => {
  execFileSync("pnpm", ["exec", command, ...args], {
    cwd: SITE,
    stdio: ["ignore", "inherit", "inherit"],
  });
};

/** Ends a command with one line instead of a stack trace. */
export const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

export const deploymentCalled = (name = ""): Deployment =>
  Object.hasOwn(deployments, name)
    ? (name as Deployment)
    : fail(`Say which one: ${Object.keys(deployments).join(" or ")}`);

/** What `cf deploy --prebuilt` would send. */
interface Built {
  readonly domains?: readonly string[];
  readonly name?: string;
  readonly previewUrls?: boolean;
  readonly workersDev?: boolean;
}

const BUILT = `${SITE}.cloudflare/output/v1/workers/default/worker.config.json`;

export const buildPages = () => {
  run("astro", "build");
};

/**
 * Packs the pages Astro built with the Worker of one deployment. A deployment
 * with the settings of the other must not get further than this.
 */
export const pack = (deployment: Deployment) => {
  run("vite", "build", "-c", "vite.worker.config.ts", "--mode", deployment);
  const built = JSON.parse(readFileSync(BUILT, "utf8")) as Built;
  const { domains, name } = deployments[deployment];
  if (
    built.name !== name ||
    built.domains?.join() !== domains.join() ||
    built.previewUrls !== false ||
    built.workersDev !== false
  ) {
    throw new Error(`The ${deployment} build has the settings of another one`);
  }
};

/** Astro first, then the Worker around it. `cf build` alone does not do it. */
export const build = (deployment: Deployment) => {
  buildPages();
  pack(deployment);
};

if (import.meta.main) {
  build(deploymentCalled(process.argv[2] ?? "production"));
}
