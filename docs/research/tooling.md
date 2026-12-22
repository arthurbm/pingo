# Pingo tooling

2026-12-20 · Documentation review

## Recorded decisions

Use [pnpm and Turborepo](../adr/0002-effect-end-to-end-with-effect-ui.md) with TypeScript, Biome and the Ultracite core preset. Run `cf` on Node, build the PWA with Vite and test Worker integrations with Vitest in `workerd`. The proposed layout is `apps/web`, `apps/worker` and `packages/domain` for shared schemas, HTTP contracts and live events. Aim for a single origin and deployment. Wait for another client before splitting out UI and client packages.

The foundation keeps that layout. `cloudflare.config.ts` and `vite.config.ts` live in `apps/web`, not in `apps/worker`, because version 2 of the Cloudflare Vite plugin loads the configuration only from the Vite root, where `index.html` is. The Worker stays a separate package that the configuration imports.

Keep the contributor prerequisites small. [Bun's native compilation](https://bun.com/docs/compiler/aot) could be useful for a later standalone CLI. Browser bundles and Workers cannot use that executable.

## Findings

- **Workspaces and tasks.** [pnpm](https://pnpm.io/workspaces) reads `pnpm-workspace.yaml` and enforces local resolution for `workspace:*` dependencies such as shared contracts. [Bun](https://bun.com/docs/pm/workspaces) supports the same protocol with workspaces in `package.json`. [Turborepo supports both](https://turborepo.dev/docs/support-policy) (pnpm 8+, Bun 1.2+) and can [order builds across packages](https://turborepo.dev/docs/crafting-your-repository/configuring-tasks) and [cache task results](https://turborepo.dev/docs/crafting-your-repository/caching).
- **Code quality.** [Bun 1.5](https://bun.com/blog/bun-v1.5) bundles `bun check` for types, `bun lint` and `bun fmt`. With pnpm, [`biome check`](https://biomejs.dev/installation/quick-start/) runs the formatter, linter and assist actions. Type checking remains a separate step. Ultracite offers [a Biome core preset](https://www.ultracite.ai/providers/biome) and [a Bun adapter](https://www.ultracite.ai/providers/bun) with different rule coverage.
- **CLI runtime.** [`cf init`](https://developers.cloudflare.com/cf/get-started/first-worker/) accepts pnpm or Bun for package installation. [`cf` requires a supported Node.js release](https://developers.cloudflare.com/cf/get-started/). Commands that load `cloudflare.config.ts` fail under Bun.
- **Worker tests.** [Bun 1.5 emulates Vitest APIs](https://bun.com/blog/bun-v1.5) but `bun test` ignores `vitest.config.ts`. [Cloudflare’s Vitest plugin](https://developers.cloudflare.com/workers/testing/vitest-integration/) runs tests in local `workerd`. [`cloudflareTest({ config: true })`](https://developers.cloudflare.com/workers/testing/vitest-integration/configuration/) from `@cloudflare/vitest-plugin` loads the project’s `cloudflare.config.ts`. [`runInDurableObject`](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/) gives tests access to an instance and its storage.

## Deploying to another Cloudflare account

**CLI.** From the directory containing `cloudflare.config.ts`, [`cf deploy --dry-run`](https://developers.cloudflare.com/cf/projects/#deploy) validates the build without credentials or uploads. For a live deployment, use `cf auth login` or `CLOUDFLARE_API_TOKEN`, then `cf deploy`. [Build Output can record an account ID](https://developers.cloudflare.com/cf/get-started/), so rebuild for the target account if it differs. Declare the [SQLite class export](https://developers.cloudflare.com/cf/projects/cloudflare-config/#declare-exports) explicitly.

**Deploy button.** [Cloudflare detects a `cf` repository](https://developers.cloudflare.com/workers/platform/deploy-buttons/#repositories-that-use-cf) by a root `cloudflare.config.ts`, a declared `cf` dependency and no Wrangler config. The defaults run `npx cf build` and `npx cf deploy --prebuilt` directly, bypassing package scripts. Omit account-specific resource IDs so supported bindings can be provisioned. [Setup skips secret prompts](https://developers.cloudflare.com/workers/platform/deploy-buttons/). Declare required secrets with `bindings.secret()` and supply values through the dashboard or `cf workers secrets update`.

## Suggested checks before offering self-deployment

Verify button detection with the Worker under `apps/`, confirm the build includes shared contracts, apply [identity migrations](../adr/0004-better-auth-d1.md) to the intended D1 binding and test the sign-in origin, account limits and [session boundary](../adr/0003-restricted-sessions.md). These checks remain untested.
