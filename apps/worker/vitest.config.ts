import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  define: { __PINGO_DEV_SERVER__: "true" },
  plugins: [cloudflareTest({ config: "../web/cloudflare.config.ts" })],
  test: { maxWorkers: 2 },
});
