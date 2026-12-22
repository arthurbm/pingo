import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { LOCAL_DATABASE, LOCAL_STATE } from "./local.ts";

/** The folder with `cloudflare.config.ts`, where every `cf` command runs. */
export const WEB = fileURLToPath(new URL("..", import.meta.url));

export const MIGRATIONS = "../worker/migrations";

/** Ends a command with one line instead of a stack trace. */
export const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

/** Runs `cf` on the operator's screen. */
export const run = (...args: readonly string[]) => {
  execFileSync("cf", args, {
    cwd: WEB,
    stdio: ["ignore", "inherit", "inherit"],
  });
};

/**
 * Runs `cf` and reads its JSON answer. Neither the answer nor a failure is
 * printed, because both can carry account IDs and addresses.
 */
export const ask = <Answer>(...args: readonly string[]): Answer => {
  try {
    return JSON.parse(
      execFileSync("cf", args, {
        cwd: WEB,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      })
    ) as Answer;
  } catch {
    return fail(
      `\`cf ${args.slice(0, 2).join(" ")}\` failed. For \`local\`, start \`pnpm dev\` once first. Otherwise check your login with \`pnpm --filter @pingo/web exec cf auth whoami\`.`
    );
  }
};

/** Points a D1 command at the data of the local server. */
export const LOCAL = ["--local", "--persist-to", LOCAL_STATE];

/** The ID of a deployed database, which stays out of the repository. */
export const findDatabase = (name: string): string | undefined =>
  ask<{ name: string; uuid: string }[]>("d1", "list", "--name", name).find(
    (database) => database.name === name
  )?.uuid;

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
      ...LOCAL,
    ],
    { cwd: WEB, stdio: ["ignore", "ignore", "inherit"] }
  );
};
