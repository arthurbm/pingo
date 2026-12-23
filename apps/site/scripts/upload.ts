import { parseArgs } from "node:util";
import {
  cfIn,
  commitIn,
  fail,
  listWorkers,
  refusalOf,
} from "@pingo/publishing";
import type { Deployment } from "../deployments.ts";
import { deployments } from "../deployments.ts";
import { deploymentCalled, SITE } from "./build.ts";

/** Uploads exactly what was built, and connects its addresses. */
export const upload = (deployment: Deployment, take: readonly string[]) => {
  const cf = cfIn(SITE);
  const refusal = refusalOf(
    { deployment, ...deployments[deployment] },
    listWorkers(cf),
    take
  );
  if (refusal) {
    fail(refusal);
  }
  cf.run("deploy", "--prebuilt", "--mode", deployment, "--tag", commitIn(SITE));
};

/** `<deployment> [--take <address>]...`, the same for every command. */
export const readArguments = () => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { take: { default: [], multiple: true, type: "string" } },
  });
  return { deployment: deploymentCalled(positionals[0]), take: values.take };
};

if (import.meta.main) {
  const { deployment, take } = readArguments();
  upload(deployment, take);
}
