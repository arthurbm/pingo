import {
  cfIn,
  commitIn,
  fail,
  listWorkers,
  refusalOf,
} from "@pingo/publishing";
import type { Deployment } from "../deployments.ts";
import { deployments } from "../deployments.ts";
import { deploymentCalled, MIGRATIONS, WEB } from "./cf.ts";

interface Database {
  readonly name: string;
  readonly uuid: string;
}

/**
 * Migrates the database and uploads exactly what was built and checked.
 *
 * Without a secrets file it only updates a deployment that exists. The Worker
 * keeps its secrets, which `cf` asks Cloudflare to take over from the version
 * before, and which it refuses to go without. A missing database is then a
 * mistake, and a new empty one in its place would leave everybody outside.
 */
export const upload = (
  deployment: Deployment,
  {
    secrets,
    take = [],
  }: { readonly secrets?: string; readonly take?: readonly string[] } = {}
) => {
  const cf = cfIn(WEB);
  const { database, domains, name } = deployments[deployment];
  const refusal = refusalOf(
    { deployment, domains, name },
    listWorkers(cf),
    take
  );
  if (refusal) {
    fail(refusal);
  }
  const { uuid } =
    cf
      .ask<readonly Database[]>("d1", "list", "--name", database)
      .find((found) => found.name === database) ??
    (secrets
      ? cf.ask<Database>("d1", "create", "--name", database)
      : fail(
          `Nothing was published, because there is no database ${database}. The first deployment needs the secrets file. See docs/setup.md.`
        ));
  // First, so the new Worker never meets an old schema. Migrations only add.
  cf.run("d1", "migrations", "apply", uuid, "--dir", MIGRATIONS);
  cf.run(
    "deploy",
    "--prebuilt",
    "--mode",
    deployment,
    "--tag",
    commitIn(WEB),
    ...(secrets ? ["--secrets-file", secrets] : [])
  );
};

if (import.meta.main) {
  upload(deploymentCalled(process.argv[2]));
}
