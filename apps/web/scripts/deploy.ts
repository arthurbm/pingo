import { accessSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { build } from "./build.ts";
import { deploymentCalled } from "./cf.ts";
import { checkOnline } from "./check-live.ts";
import { upload } from "./upload.ts";

/**
 * Everything that publishing from a computer does. GitHub runs each part.
 *
 *     <deployment> [<secrets file>] [--take <address>]... [--with-restore]
 */
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    take: { default: [], multiple: true, type: "string" },
    /** For as long as a restore takes. See docs/backup.md. */
    "with-restore": { default: false, type: "boolean" },
  },
});
const [name, secretsFile] = positionals;
const deployment = deploymentCalled(name);
// pnpm runs scripts in the package. A relative path means where you typed it.
const secrets =
  secretsFile && resolve(process.env.INIT_CWD ?? ".", secretsFile);
if (secrets) {
  accessSync(secrets);
}

build(deployment, values["with-restore"]);
upload(deployment, { ...(secrets && { secrets }), take: values.take });
await checkOnline(deployment);
