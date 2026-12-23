import { dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const NAME = "@pingo/theme/fonts/latin.woff2";
const FILE = fileURLToPath(import.meta.resolve(NAME));

/**
 * Lets the page ask for its font before its styles arrive. Vite follows the name
 * of a package in code and in CSS, but not in HTML.
 */
export const themeFont = (): Plugin => ({
  name: "pingo:theme-font",
  transformIndexHtml: {
    handler: (page, { filename, server }) =>
      page.replace(
        NAME,
        server ? `/@fs${FILE}` : relative(dirname(filename), FILE)
      ),
    order: "pre",
  },
});
