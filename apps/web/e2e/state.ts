import { createHash } from "node:crypto";
import { existsSync } from "node:fs";

const MEMORY = "/dev/shm";
/** Each checkout has its own, because their migrations can differ. */
const checkout = createHash("sha256")
  .update(import.meta.dirname)
  .digest("hex")
  .slice(0, 12);

/**
 * Where the browser tests' server keeps its data. In memory where there is
 * such a place: the server waits for the disk at each write, and on a busy one
 * that took longer than the app waits before it says "pending".
 */
export const STATE = existsSync(MEMORY)
  ? `${MEMORY}/pingo-e2e-${checkout}`
  : ".cloudflare/e2e-state";
