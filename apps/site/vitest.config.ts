import { defineConfig } from "vitest/config";

/** What the Worker answers. The page itself is tested in `e2e`. */
export default defineConfig({ test: { include: ["test/**/*.test.ts"] } });
