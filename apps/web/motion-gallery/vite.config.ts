import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import type { Plugin } from "vite";
import { defineConfig } from "vite";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** The phone in the page runs the real app, with a server that lives in it. */
const inventedServer: Plugin = {
  enforce: "pre",
  name: "pingo:invented-server",
  async resolveId(source, importer, options) {
    const found = await this.resolve(source, importer, {
      ...options,
      skipSelf: true,
    });
    return found?.id === here("../src/server.ts")
      ? here("./invented-server.ts")
      : found;
  },
};

/**
 * Plays every gesture of Pingo and every movement of the interface. It is a
 * separate page with its own server and never part of the app. See
 * `refuseLocalModules` in ../vite.config.ts.
 */
export default defineConfig({
  cacheDir: here("../node_modules/.vite-motion-gallery"),
  plugins: [inventedServer, tailwindcss()],
  root: here(".."),
  server: {
    fs: { allow: [here("../../..")] },
    port: Number(process.env.PINGO_MOTION_PORT ?? "5180"),
    strictPort: true,
  },
});
