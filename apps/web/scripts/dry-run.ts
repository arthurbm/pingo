import { execFileSync } from "node:child_process";
import { build } from "./build.ts";
import { WEB } from "./cf.ts";

/** Builds and checks both deployments, without credentials or uploads. */
build("development");
build("production");

/** A build that reaches the local-only code must fail, or the check is blind. */
let refused = false;
try {
  execFileSync("cf", ["build", "--mode", "production"], {
    cwd: WEB,
    env: { ...process.env, PINGO_PROVE_REFUSAL: "1" },
    stdio: "pipe",
  });
} catch (error) {
  refused = String((error as { stderr: Buffer }).stderr).includes(
    "Local-only module in a deployable build"
  );
}
if (!refused) {
  throw new Error("A build with the development identity was not refused");
}
