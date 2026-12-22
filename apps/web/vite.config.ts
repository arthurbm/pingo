import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { serviceWorker } from "./service-worker-plugin.ts";

export default defineConfig(({ command }) => ({
  define: {
    // Enables the development identity. A build is never "serve", in any mode.
    __PINGO_DEV_SERVER__: JSON.stringify(command === "serve"),
  },
  plugins: [
    tailwindcss(),
    serviceWorker(),
    cloudflare({
      inspectorPort: false,
      persistState: { path: process.env.PINGO_STATE ?? ".cloudflare/state" },
    }),
  ],
  server: { port: 5173, strictPort: true },
}));
