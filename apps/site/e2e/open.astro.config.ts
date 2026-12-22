import { fileURLToPath } from "node:url";
import site from "../astro.config.ts";

const settings = fileURLToPath(new URL("../src/settings.ts", import.meta.url));

/** The page with the setting of the main button turned on, and nothing else. */
export default {
  ...site,
  cacheDir: "./node_modules/.astro-open",
  outDir: "./dist-open",
  root: fileURLToPath(new URL("..", import.meta.url)),
  vite: {
    plugins: [
      {
        enforce: "pre" as const,
        load: (id: string) =>
          id === settings ? "export const PINGO_IS_OPEN = true;" : undefined,
        name: "pingo:open",
      },
    ],
  },
};
