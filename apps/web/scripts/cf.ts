import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { fail } from "@pingo/publishing";
import type { Deployment } from "../deployments.ts";
import { deployments, isDeployment } from "../deployments.ts";
import { LOCAL_DATABASE, LOCAL_STATE } from "./local.ts";

/** The folder with `cloudflare.config.ts`, where every `cf` command runs. */
export const WEB = fileURLToPath(new URL("..", import.meta.url));

export const MIGRATIONS = "../worker/migrations";

export const deploymentCalled = (name?: string): Deployment =>
  isDeployment(name)
    ? name
    : fail(`Say which one: ${Object.keys(deployments).join(" or ")}`);

/** Runs `cf` on the screen. For what needs no account, so shows no ID. */
export const run = (...args: readonly string[]) => {
  execFileSync("cf", args, {
    cwd: WEB,
    stdio: ["ignore", "inherit", "inherit"],
  });
};

/** Only for before the local server starts. */
export const migrateLocal = () => {
  execFileSync(
    "cf",
    [
      "d1",
      "migrations",
      "apply",
      LOCAL_DATABASE,
      "--dir",
      MIGRATIONS,
      "--local",
      "--persist-to",
      LOCAL_STATE,
    ],
    { cwd: WEB, stdio: ["ignore", "ignore", "inherit"] }
  );
};
