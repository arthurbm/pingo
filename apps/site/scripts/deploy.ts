import { build } from "./build.ts";
import { checkOnline } from "./check-live.ts";
import { readArguments, upload } from "./upload.ts";

/** Everything that publishing from a computer does. GitHub runs each part. */
const { deployment, take } = readArguments();
build(deployment);
upload(deployment, take);
await checkOnline(deployment);
