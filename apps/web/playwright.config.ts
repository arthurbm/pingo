import { defineConfig } from "@playwright/test";
import { STATE } from "./e2e/state.ts";

const port = process.env.PINGO_E2E_PORT ?? "5199";
const baseURL = `http://localhost:${port}`;
/** See e2e/built-app.vite.ts. */
const builtURL = `http://localhost:${Number(port) + 1}`;

/** What depends on the service worker, or on there being none. */
const BUILT = ["*capture.spec.ts", "export.spec.ts", "work*.spec.ts"];

export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  // One that fails and then passes is listed as flaky, and holds nothing up.
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  testDir: "e2e",
  projects: [
    { name: "app", testIgnore: BUILT },
    {
      name: "built app",
      testMatch: BUILT,
      use: { baseURL: builtURL },
    },
  ],
  use: { baseURL, trace: "retain-on-failure" },
  webServer: [
    {
      // What `cf dev` runs. `cf` starts it in another process group, so
      // stopping `cf dev` from here would leave the server behind.
      command:
        'rm -rf "$PINGO_STATE" && node scripts/migrate-local.ts && exec pnpm exec vite',
      // Its own data, new each time, so a run never touches what `pnpm dev`
      // stores.
      env: { PINGO_PORT: port, PINGO_STATE: STATE },
      url: baseURL,
    },
    {
      command:
        "pnpm exec vite build -c e2e/built-app.vite.ts && exec pnpm exec vite preview -c e2e/built-app.vite.ts",
      env: { PINGO_E2E_PORT: port },
      url: builtURL,
    },
  ],
  workers: 2,
});
