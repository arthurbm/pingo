import { accessSync } from "node:fs";
import { resolve } from "node:path";
import { deployments, isDeployment } from "../deployments.ts";
import { build } from "./build.ts";
import { ask, findDatabase, MIGRATIONS, run } from "./cf.ts";

const [deployment, secretsFile, option] = process.argv.slice(2);
/** For as long as a restore takes. See docs/backup.md. */
const withRestore = option === "--with-restore";
if (
  !(isDeployment(deployment) && secretsFile) ||
  (option !== undefined && !withRestore)
) {
  throw new Error(
    "Usage: pnpm deploy:development <secrets file> or pnpm deploy:production <secrets file>, and --with-restore to restore notes"
  );
}
// pnpm runs scripts in the package. A relative path means where you typed it.
const secrets = resolve(process.env.INIT_CWD ?? ".", secretsFile);
accessSync(secrets);

build(deployment, withRestore);

const { database } = deployments[deployment];
const id =
  findDatabase(database) ??
  ask<{ uuid: string }>("d1", "create", "--name", database).uuid;
// First, so the new Worker never meets an old schema. Migrations only add.
run("d1", "migrations", "apply", id, "--dir", MIGRATIONS);

// Exactly the files that were checked.
run("deploy", "--prebuilt", "--mode", deployment, "--secrets-file", secrets);
