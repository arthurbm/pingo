import { fileURLToPath } from "node:url";
import site from "../astro.config.ts";

const settings = fileURLToPath(new URL("../src/settings.ts", import.meta.url));

/** The page with the setting of the main button turned off, and nothing else. */
export default {
  ...site,
  cacheDir: "./node_modules/.astro-closed",
  outDir: "./dist-closed",
  root: fileURLToPath(new URL("..", import.meta.url)),
  vite: {
    plugins: [
      {
        enforce: "pre" as const,
        load: (id: string) =>
          id === settings ? "export const PINGO_IS_OPEN = false;" : undefined,
        name: "pingo:closed",
      },
    ],
  },
};
