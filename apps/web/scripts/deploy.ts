import { accessSync } from "node:fs";
import { resolve } from "node:path";
import { deployments, isDeployment } from "../deployments.ts";
import { build } from "./build.ts";
import { ask, findDatabase, MIGRATIONS, run } from "./cf.ts";

const [deployment, secretsFile] = process.argv.slice(2);
if (!(isDeployment(deployment) && secretsFile)) {
  throw new Error(
    "Usage: pnpm deploy:development <secrets file> or pnpm deploy:production <secrets file>"
  );
}
// pnpm runs scripts in the package. A relative path means where you typed it.
const secrets = resolve(process.env.INIT_CWD ?? ".", secretsFile);
accessSync(secrets);

build(deployment);

const { database } = deployments[deployment];
const id =
  findDatabase(database) ??
  ask<{ uuid: string }>("d1", "create", "--name", database).uuid;
// First, so the new Worker never meets an old schema. Migrations only add.
run("d1", "migrations", "apply", id, "--dir", MIGRATIONS);

// Exactly the files that were checked.
run("deploy", "--prebuilt", "--mode", deployment, "--secrets-file", secrets);
