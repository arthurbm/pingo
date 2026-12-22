# Pingo

A private, real-time inbox for thoughts, prompts and snippets across your devices. Pingo is under construction: today you can write, read and copy **Notes**, see them live in every open window, and keep capturing without a connection. Sign-in and deployment do not exist yet. Read the [product brief](docs/product.md) for where it is going.

## Run it locally

You need Node.js 24.11 or later and [pnpm](https://pnpm.io/installation) 11. No Cloudflare account is needed.

```sh
pnpm install
pnpm dev
```

Open <http://localhost:5173>. The web app and the Worker reload as you edit. Local data lives in `apps/web/.cloudflare/state`.

The local server signs you in as the owner `dev`. To act as someone else, set the `pingo-dev-owner` cookie. A build removes this identity, so a deployed Worker refuses it in every mode.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Starts the app and the Worker on port 5173 |
| `pnpm check` | Runs everything below |
| `pnpm lint` | Checks formatting and lint rules. `pnpm fix` applies the safe fixes |
| `pnpm typecheck` | Generates the Worker types and checks every package |
| `pnpm test` | Tests the Worker over HTTP and WebSocket in `workerd` |
| `pnpm test:e2e` | Tests the running app in phone and desktop browsers |
| `pnpm deploy:dry-run` | Builds and validates both deployments without credentials or uploads |

Install the test browser once with `pnpm --filter @pingo/web exec playwright install chromium`. The browser tests use ports 5199 and 5200. Set `PINGO_E2E_PORT` to change the first. The capture tests run on a build of the web app, because the development server has no service worker.

## Layout

- `apps/web` is the browser app and the deployable project. It holds `cloudflare.config.ts` and `vite.config.ts` because the Cloudflare Vite plugin reads its configuration from the folder that contains `index.html`. `src/notes/note-sync.ts` owns saving and the live connection. `src/this-browser.ts` decides whether this browser may keep anything on the device, and `src/notes/note-store.ts` keeps it.
- `apps/worker` is the Worker and the Durable Object that holds each owner's data. `src/access.ts` alone decides what a session may read and write.
- `packages/domain` has the schemas, the HTTP contract and the live events both sides share.

## Environments

`cf` modes select the deployment. Each one has its own Worker, Durable Objects and identity database.

| Mode | Worker | Identity database |
| --- | --- | --- |
| `development` | `pingo-dev` | `pingo-identity-dev` |
| `production` | `pingo` | `pingo-identity` |

To create the accounts and credentials a deployment needs, follow the [setup guide](docs/setup.md).

## Dependencies

Versions are exact. Update them on purpose, together with the lockfile. Keep `effect` and every `@effect/*` package on the same version. `effect/ui` is experimental and can change in a patch release.

The interface font is [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next), served from this repository under the [SIL Open Font License](apps/web/src/fonts/LICENSE).
