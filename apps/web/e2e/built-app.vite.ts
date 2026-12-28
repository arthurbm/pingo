import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { PAGE_HEADERS } from "../../worker/src/page-headers.ts";
import { firstPaint } from "../first-paint-plugin.ts";
import { opening } from "../opening-plugin.ts";
import { serviceWorker } from "../service-worker-plugin.ts";
import { themeFont } from "../theme-font-plugin.ts";

const port = Number(process.env.PINGO_E2E_PORT ?? "5199");
const server = `http://localhost:${port}`;
const outDir = ".cloudflare/e2e-app";

/**
 * The web app as it is deployed, in front of the development Worker. Only a
 * build has the service worker, and only the development server has an identity
 * to test with.
 */
export default defineConfig({
  build: { emptyOutDir: true, outDir },
  plugins: [
    tailwindcss(),
    themeFont(),
    firstPaint(),
    opening(),
    serviceWorker(),
  ],
  preview: {
    // As the Worker sends them, so that a page it would break fails here too.
    headers: PAGE_HEADERS,
    port: port + 1,
    proxy: {
      // Deployed, the app and the API share one origin, so say so here too.
      "/api": { headers: { origin: server }, target: server, ws: true },
    },
    strictPort: true,
  },
});
