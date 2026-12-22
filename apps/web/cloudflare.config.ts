import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "../worker/src/index.ts" with { type: "cf-worker" };

/**
 * Each mode is a separate Worker with its own Durable Objects and identity
 * database. `cf dev` uses `development`, a build without `--mode` uses
 * `production` and Vitest uses `test`.
 */
export default defineConfig(({ mode }) => {
  const suffix = mode === "production" ? "" : "-dev";
  return {
    worker: {
      assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/api/*"],
      },
      compatibilityDate: "2026-12-10",
      entrypoint,
      env: {
        IDENTITY: bindings.d1({ name: `pingo-identity${suffix}` }),
      },
      exports: {
        OwnerObject: exports.durableObject({ storage: "sqlite" }),
      },
      name: `pingo${suffix}`,
      observability: {
        enabled: true,
        logs: { enabled: true },
        traces: { enabled: true, headSamplingRate: 0.05 },
      },
      previewUrls: false,
      workersDev: false,
    },
  };
});
