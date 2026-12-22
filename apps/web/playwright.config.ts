import { defineConfig } from "@playwright/test";

const port = process.env.PINGO_E2E_PORT ?? "5199";
const baseURL = `http://localhost:${port}`;
/** See e2e/built-app.vite.ts. */
const builtURL = `http://localhost:${Number(port) + 1}`;

export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  reporter: "list",
  testDir: "e2e",
  projects: [
    { name: "app", testIgnore: "capture.spec.ts" },
    {
      name: "built app",
      testMatch: "capture.spec.ts",
      use: { baseURL: builtURL },
    },
  ],
  use: { baseURL, trace: "retain-on-failure" },
  webServer: [
    {
      // What `cf dev` runs. `cf` starts it in another process group, so
      // stopping `cf dev` from here would leave the server behind.
      command: `pnpm exec vite --port ${port}`,
      // Its own data, so a run never touches what `pnpm dev` stores.
      env: { PINGO_STATE: ".cloudflare/e2e-state" },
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
