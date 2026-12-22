import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

/** Packs the pages Astro built and the Worker into what `cf` uploads. */
export default defineConfig({
  plugins: [cloudflare({ inspectorPort: false })],
  // Tests ask for other hosts, such as `www`.
  preview: { allowedHosts: true },
  publicDir: "dist",
});
