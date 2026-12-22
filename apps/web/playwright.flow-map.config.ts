import { defineConfig } from "@playwright/test";
import tests from "./playwright.config.ts";

const [server] = [tests.webServer ?? []].flat();
if (!server) {
  throw new Error("The browser tests start no server to photograph.");
}

/** Its own data, new each time, so that Ana always starts from nothing. */
const STATE = ".cloudflare/flow-map-state";

/** Runs flow-map/draw.ts against the server that the browser tests use. */
export default defineConfig({
  ...tests,
  forbidOnly: false,
  outputDir: ".cloudflare/flow-map-results",
  projects: [{ name: "flow map", testMatch: "draw.ts" }],
  testDir: "flow-map",
  use: { ...tests.use, actionTimeout: 10_000 },
  webServer: {
    ...server,
    command: `rm -rf ${STATE} && ${server.command}`,
    env: { ...server.env, PINGO_STATE: STATE },
  },
});
