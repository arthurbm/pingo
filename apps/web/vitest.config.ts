import { defineConfig } from "vitest/config";

/** The rules of the app that need no browser. The rest is in `e2e`. */
export default defineConfig({
  test: {
    // Read as text. Without this it arrives empty.
    css: { include: [/styles\.css/u] },
    include: ["test/**/*.test.ts"],
    setupFiles: ["./test/setup.ts"],
  },
});
