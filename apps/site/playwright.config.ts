import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PINGO_SITE_PORT ?? 5210);
/** What a deployment serves: the built pages behind the Worker. */
const baseURL = `http://localhost:${port}`;
/** The same page while not everyone can sign in. See e2e/closed.astro.config.ts. */
export const closedURL = `http://localhost:${port + 1}`;

export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    // The main path must work in the other two engines too.
    { grep: /@path/u, name: "firefox", use: devices["Desktop Firefox"] },
    {
      // Without a graphics card it draws about four frames a second in CI, and a
      // long flight then takes more than the usual five seconds.
      expect: { timeout: 15_000 },
      grep: /@path/u,
      name: "webkit",
      timeout: 60_000,
      use: devices["Desktop Safari"],
    },
  ],
  reporter: "list",
  testDir: "e2e",
  use: { baseURL, trace: "retain-on-failure" },
  // Two previews of one project on purpose, so each skips Vite's lock.
  webServer: [
    {
      command: `node scripts/build.ts production && exec pnpm exec vite preview -c vite.worker.config.ts --bypass-lock --strictPort --port ${port}`,
      url: `${baseURL}/pt/`,
    },
    {
      command: `pnpm exec astro build --config e2e/closed.astro.config.ts && exec pnpm exec vite preview --outDir dist-closed --bypass-lock --strictPort --port ${port + 1}`,
      url: `${closedURL}/pt/`,
    },
  ],
  workers: 2,
});
