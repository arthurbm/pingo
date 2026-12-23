import { defineConfig } from "@playwright/test";
import landing from "../site/playwright.config.ts";
import tests from "./playwright.config.ts";

/** The first server of a suite: the running app, or the published page. */
const serverOf = ({ webServer }: typeof tests) => {
  const [server] = [webServer ?? []].flat();
  if (!server) {
    throw new Error("The browser tests start no server to photograph.");
  }
  return server;
};
const app = serverOf(tests);

/** Its own data, new each time, so that Ana always starts from nothing. */
const STATE = ".cloudflare/flow-map-state";

/** Where the landing page answers. */
export const baseURL = landing.use?.baseURL;

/** Runs flow-map/draw.ts against the servers that the browser tests use. */
export default defineConfig({
  ...tests,
  forbidOnly: false,
  outputDir: ".cloudflare/flow-map-results",
  projects: [{ name: "flow map", testMatch: "draw.ts" }],
  testDir: "flow-map",
  use: { ...tests.use, actionTimeout: 10_000 },
  webServer: [
    { ...app, env: { ...app.env, PINGO_STATE: STATE } },
    { ...serverOf(landing), cwd: "../site" },
  ],
});
