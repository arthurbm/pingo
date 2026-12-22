import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "../worker/src/index.ts" with { type: "cf-worker" };
import { PER_ADDRESS, PER_PERSON } from "../worker/src/limits.ts";
import { deployments } from "./deployments.ts";

/**
 * A build without `--mode` uses `production`. The local server also starts from
 * `development`, and vite.config.ts then replaces what only works deployed.
 */
export default defineConfig(({ mode }) => {
  const { app, database, domains, maxAccounts, name } =
    deployments[mode === "production" ? "production" : "development"];
  return {
    worker: {
      assets: {
        notFoundHandling: "single-page-application",
        // The Worker picks the page by host name. Built files need no choice.
        runWorkerFirst: ["/*", "!/assets/*"],
      },
      compatibilityDate: "2026-12-10",
      domains,
      entrypoint,
      env: {
        ADDRESS_REQUESTS: bindings.rateLimit({
          namespace: "1",
          simple: PER_ADDRESS.requests,
        }),
        APP_ORIGIN: bindings.text(`https://${app}`),
        ASSETS: bindings.assets(),
        BETTER_AUTH_SECRET: bindings.secret(),
        GOOGLE_CLIENT_ID: bindings.secret(),
        GOOGLE_CLIENT_SECRET: bindings.secret(),
        IDENTITY: bindings.d1({ name: database }),
        // Empty for no limit.
        MAX_ACCOUNTS: bindings.text(maxAccounts?.toString() ?? ""),
        PERSON_REQUESTS: bindings.rateLimit({
          namespace: "2",
          simple: PER_PERSON.requests,
        }),
      },
      exports: {
        OwnerObject: exports.durableObject({ storage: "sqlite" }),
      },
      name,
      observability: {
        enabled: true,
        logs: { enabled: true },
        // Google returns its one-time code in the address.
        redactQueryString: true,
        traces: { enabled: true, headSamplingRate: 0.05 },
      },
      previewUrls: false,
      workersDev: false,
    },
  };
});
