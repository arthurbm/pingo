import type { CloudflareConfig } from "@cloudflare/vite-plugin";
import { cloudflare } from "@cloudflare/vite-plugin";
import { EMULATED_CLIENT } from "@pingo/emulated-google";
import tailwindcss from "@tailwindcss/vite";
import { bindings } from "cf/config";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import { firstPaint } from "./first-paint-plugin.ts";
import { opening } from "./opening-plugin.ts";
import { emulatedGooglePlugin } from "./scripts/emulated-google-plugin.ts";
import { LOCAL_DATABASE, LOCAL_PORT, LOCAL_STATE } from "./scripts/local.ts";
import { serviceWorker } from "./service-worker-plugin.ts";
import { themeFont } from "./theme-font-plugin.ts";

const origin = `http://localhost:${LOCAL_PORT}`;

/**
 * Turns the development deployment into the local one: the entry with the
 * development identity, an emulated Google and secrets that protect nothing.
 */
const local = (deployed: CloudflareConfig): CloudflareConfig => {
  const worker = deployed.worker as Record<string, unknown> & {
    assets: object;
    env: object;
  };
  return {
    ...deployed,
    worker: {
      ...worker,
      assets: {
        ...worker.assets,
        // Vite serves its own modules, so the Worker only gets what it answers.
        runWorkerFirst: ["/", "/api/*", "/privacy", "/terms"],
      },
      entrypoint: "../worker/src/dev/server.ts",
      env: {
        ...worker.env,
        APP_ORIGIN: bindings.text(origin),
        BETTER_AUTH_SECRET: bindings.text("only-for-this-machine-0123456789"),
        GOOGLE_CLIENT_ID: bindings.text(EMULATED_CLIENT.id),
        GOOGLE_CLIENT_SECRET: bindings.text(EMULATED_CLIENT.secret),
        IDENTITY: bindings.d1({ id: LOCAL_DATABASE }),
      },
    } as never,
  };
};

/** The deployment that can also restore a person's notes. See build.ts. */
const withRestore = (deployed: CloudflareConfig): CloudflareConfig => ({
  ...deployed,
  worker: {
    ...(deployed.worker as object),
    entrypoint: "../worker/src/restore/index.ts",
  } as never,
});

const LOCAL_ONLY =
  /\/worker\/src\/dev\/|\/emulated-google\/|\/@emulators\/|\/motion-gallery\//u;

/**
 * No build may contain the development identity, the emulated Google or the page
 * that plays every movement over an invented server.
 */
const refuseLocalModules: Plugin = {
  apply: "build",
  enforce: "pre",
  load(id) {
    if (LOCAL_ONLY.test(id)) {
      this.error(`Local-only module in a deployable build: ${id}`);
    }
  },
  name: "pingo:refuse-local-modules",
  sharedDuringBuild: true,
};

export default defineConfig(({ command }) => ({
  plugins: [
    refuseLocalModules,
    emulatedGooglePlugin(origin),
    tailwindcss(),
    themeFont(),
    firstPaint(),
    opening(),
    serviceWorker(),
    cloudflare({
      // `PINGO_PROVE_REFUSAL` lets dry-run.ts check that such a build fails.
      ...((command === "serve" || process.env.PINGO_PROVE_REFUSAL) && {
        config: local,
      }),
      ...(command === "build" &&
        process.env.PINGO_WITH_RESTORE && { config: withRestore }),
      inspectorPort: false,
      persistState: { path: LOCAL_STATE },
    }),
  ],
  server: { port: LOCAL_PORT, strictPort: true },
}));
