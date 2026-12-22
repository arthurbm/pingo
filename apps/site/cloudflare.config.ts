import { bindings, defineConfig } from "cf/config";
import { deployments } from "./deployments.ts";
import * as entrypoint from "./src/worker.ts" with { type: "cf-worker" };

/** A build without `--mode` uses `production`. */
export default defineConfig(({ mode }) => {
  const { domains, name } =
    deployments[mode === "production" ? "production" : "development"];
  return {
    worker: {
      assets: {
        notFoundHandling: "404-page",
        // The Worker chooses the language. Built files need no choice, and
        // serving them this way is free.
        runWorkerFirst: ["/*", "!/_astro/*"],
      },
      compatibilityDate: "2026-12-10",
      domains,
      entrypoint,
      env: {
        ASSETS: bindings.assets(),
        VERSION: bindings.versionMetadata(),
      },
      name,
      previewUrls: false,
      workersDev: false,
    },
  };
});
