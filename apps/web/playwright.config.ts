import { defineConfig } from "@playwright/test";

const port = process.env.PINGO_E2E_PORT ?? "5199";
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  reporter: "list",
  testDir: "e2e",
  use: { baseURL, trace: "retain-on-failure" },
  webServer: {
    // What `cf dev` runs. `cf` starts it in another process group, so stopping
    // `cf dev` from here would leave the server behind.
    command: `pnpm exec vite --port ${port}`,
    // Its own data, so a run never touches what `pnpm dev` stores.
    env: { PINGO_STATE: ".cloudflare/e2e-state" },
    url: baseURL,
  },
  workers: 2,
});
