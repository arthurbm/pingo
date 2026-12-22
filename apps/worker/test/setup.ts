import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { vi } from "vitest";

await applyD1Migrations(
  env.IDENTITY,
  (env as unknown as { MIGRATIONS: Parameters<typeof applyD1Migrations>[1] })
    .MIGRATIONS
);

// Only slows a guess down. pin.test.ts proves that it does.
vi.spyOn(scheduler, "wait").mockResolvedValue(undefined);
