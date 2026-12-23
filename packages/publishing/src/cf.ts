import { spawnSync } from "node:child_process";
import { hide } from "./hide.ts";

/** Ends a command with one line instead of a stack trace. */
export const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

/**
 * `cf` in the folder of one app, for everything that needs the account.
 *
 * Whatever it says goes through `hide`, also when it fails: a stack trace has
 * the whole command, with the ID of the database. That is also why it never
 * sees the screen. With one, `cf` asks before it takes an address, gets no
 * answer here and leaves the new version without it. See `refusalOf`.
 */
export const cfIn = (folder: string) => {
  const call = (args: readonly string[]) => {
    const { error, status, stderr, stdout } = spawnSync(
      "pnpm",
      ["exec", "cf", ...args],
      {
        cwd: folder,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      }
    );
    if (error || status !== 0) {
      const said = error?.message ?? `${stdout}\n${stderr}`.trim();
      fail(
        `${hide(said)}\n\`cf ${args.slice(0, 2).join(" ")}\` failed. On a computer, check the login with \`cf auth whoami\`. In GitHub, check the token.`
      );
    }
    return { stderr, stdout };
  };
  return {
    /** Reads the JSON answer, and shows none of it. */
    ask: <Answer>(...args: readonly string[]) =>
      JSON.parse(call(args).stdout) as Answer,
    run: (...args: readonly string[]) => {
      const { stderr, stdout } = call(args);
      console.log(hide(`${stdout}${stderr}`));
    },
  };
};

export type Cf = ReturnType<typeof cfIn>;
