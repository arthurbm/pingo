import { spawnSync } from "node:child_process";

/**
 * Runs Playwright in the folder of the app that asks, one run at a time on the
 * whole computer. Two at once, even from two worktrees, starve each other and
 * fail for no reason of the code. Whoever comes second waits for its turn.
 *
 * Without `flock`, as on a Mac, or in CI, where nobody else runs, it only runs.
 */
const asked = process.argv.slice(2);

/**
 * Every browser test takes minutes, and CI runs them for each pull request. A
 * filter that is not the name of a file can match the folder of the checkout,
 * and then it runs all of them by accident.
 */
const isNarrow =
  asked.some((arg) => arg.includes(".spec.ts")) ||
  asked.some((arg) => arg === "-g" || arg.startsWith("--grep"));
const wantsAll = asked.includes("--all");
if (!(process.env.CI || isNarrow || wantsAll)) {
  console.error(
    'Say which ones: `test:e2e notes.spec.ts -g "caret"`. CI runs them all. To run them all here, add `--all`.'
  );
  process.exit(1);
}

/** Not the folder of `TMPDIR`, which changes from one agent to another. */
const LOCK = "/tmp/pingo-browser-tests.lock";
const WAIT_SECONDS = 1800;
/** What `flock` answers when the wait was too long. Playwright never does. */
const TOO_LONG = 75;

const tests = [
  "pnpm",
  "exec",
  "playwright",
  "test",
  ...asked.filter((arg) => arg !== "--all"),
];
const run = ([command = "", ...args]: readonly string[]) =>
  spawnSync(command, args, { stdio: "inherit" });

const isAlone =
  Boolean(process.env.CI) ||
  spawnSync("flock", ["--version"], { stdio: "ignore" }).status !== 0;

if (!isAlone && run(["flock", "-n", LOCK, "true"]).status !== 0) {
  console.log("Other browser tests are running. These start when they end.");
}

const { status } = run(
  isAlone
    ? tests
    : ["flock", "-w", `${WAIT_SECONDS}`, "-E", `${TOO_LONG}`, LOCK, ...tests]
);
if (status === TOO_LONG) {
  console.error(`Gave up after ${WAIT_SECONDS / 60} minutes in the queue.`);
}
process.exitCode = status ?? 1;
