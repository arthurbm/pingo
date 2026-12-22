import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Plugin } from "vite";
import { transformWithOxc } from "vite";

const SOURCE = new URL("src/service-worker.ts", import.meta.url).pathname;

/**
 * Builds `src/service-worker.ts` into `/sw.js` with the list of files that open
 * the app offline. The page registers it, and only on a personal browser.
 */
export const serviceWorker = (): Plugin => ({
  apply: "build",
  applyToEnvironment: ({ name }) => name === "client",
  enforce: "post",
  async generateBundle(_, bundle) {
    const version = createHash("sha256");
    const files: string[] = [];
    for (const output of Object.values(bundle)) {
      if (output.fileName.endsWith(".map")) {
        continue;
      }
      version.update(output.fileName);
      version.update(output.type === "chunk" ? output.code : output.source);
      // Cloudflare redirects /index.html to /, and a redirect opens no page.
      files.push(output.fileName === "index.html" ? "" : output.fileName);
    }
    if (!files.includes("")) {
      this.error("The service worker found no index.html to keep");
    }
    const { code } = await transformWithOxc(
      await readFile(SOURCE, "utf8"),
      SOURCE,
      {
        define: {
          __SHELL_FILES__: JSON.stringify(files.sort().map((f) => `/${f}`)),
          __SHELL_VERSION__: JSON.stringify(version.digest("hex").slice(0, 16)),
        },
      }
    );
    this.emitFile({ fileName: "sw.js", source: code, type: "asset" });
  },
  name: "pingo:service-worker",
});
