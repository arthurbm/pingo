import { execFileSync } from "node:child_process";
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

/** Packs the pages Astro built with the Worker of one deployment. */
export const pack = (deployment: Deployment) => {
  run("vite", "build", "-c", "vite.worker.config.ts", "--mode", deployment);
};

/** Astro first, then the Worker around it. `cf build` alone does not do it. */
if (import.meta.main) {
  const mode = process.argv[2] ?? "production";
  if (!Object.hasOwn(deployments, mode)) {
    throw new Error(`There is no deployment called ${mode}`);
  }
  run("astro", "build");
  pack(mode as Deployment);
}
