import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { serviceWorker } from "../service-worker-plugin.ts";

const port = Number(process.env.PINGO_E2E_PORT ?? "5199");
const outDir = ".cloudflare/e2e-app";

/**
 * The web app as it is deployed, in front of the development Worker. Only a
 * build has the service worker, and only the development server has an identity
 * to test with.
 */
export default defineConfig({
  build: { emptyOutDir: true, outDir },
  plugins: [tailwindcss(), serviceWorker()],
  preview: {
    port: port + 1,
    proxy: { "/api": { target: `http://localhost:${port}`, ws: true } },
    strictPort: true,
  },
});
