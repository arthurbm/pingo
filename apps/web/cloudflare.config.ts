import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "../worker/src/index.ts" with { type: "cf-worker" };

/** The zone in the operator's Cloudflare account. Deploy your own copy by changing it. */
const DOMAIN = "pingonotes.com";

/**
 * The two deployments. Each is a separate Worker with its own domain, Durable
 * Objects, identity database and secrets.
 */
const deployments = {
  development: {
    app: `dev.${DOMAIN}`,
    database: "pingo-identity-dev",
    domains: [`dev.${DOMAIN}`],
    name: "pingo-dev",
  },
  production: {
    app: `app.${DOMAIN}`,
    database: "pingo-identity",
    // The root holds the public pages, which the same Worker serves.
    domains: [`app.${DOMAIN}`, DOMAIN],
    name: "pingo",
  },
};

/**
 * A build without `--mode` uses `production`. The local server also starts from
 * `development`, and vite.config.ts then replaces what only works deployed.
 */
export default defineConfig(({ mode }) => {
  const { app, database, domains, name } =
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
        APP_ORIGIN: bindings.text(`https://${app}`),
        ASSETS: bindings.assets(),
        BETTER_AUTH_SECRET: bindings.secret(),
        GOOGLE_CLIENT_ID: bindings.secret(),
        GOOGLE_CLIENT_SECRET: bindings.secret(),
        IDENTITY: bindings.d1({ name: database }),
      },
      exports: {
        OwnerObject: exports.durableObject({ storage: "sqlite" }),
      },
      name,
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
