# Pingo

A private, real-time inbox for thoughts, prompts and snippets across your devices. Pingo is under construction. Today anyone with a Google account can sign in on any device of theirs, write, read and copy **Notes**, see them live in every open window, keep capturing without a connection, share chosen **Collections** with a work computer by QR code, find and copy a **Note** by keyboard, look at one **Collection** at a time, and delete the account with everything in it. Read the [product brief](docs/product.md) for where it is going.

## Run it locally

You need Node.js 24.11 or later and [pnpm](https://pnpm.io/installation) 11. No Cloudflare account is needed.

```sh
pnpm install
pnpm dev
```

Open <http://localhost:5173>. The web app and the Worker reload as you edit. Local data lives in `apps/web/.cloudflare/state`.

Google is emulated, so signing in needs no credentials. Its page offers `ana@example.com` and `bruno@example.com`. To skip the sign-in, set the cookie `pingo-dev-owner=<any name>`: that browser has full access as that owner. Use Chrome or Firefox, because Safari refuses secure cookies on `localhost`.

Neither the emulated Google nor that cookie exists in a deployed Worker. Their code is in `apps/worker/src/dev` and `packages/emulated-google`, only the local server and the tests start there, and a build that reaches it fails.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Starts the app and the Worker on port 5173 |
| `pnpm check` | Runs everything below |
| `pnpm lint` | Checks formatting and lint rules. `pnpm fix` applies the safe fixes |
| `pnpm typecheck` | Generates the Worker types and checks every package |
| `pnpm test` | Tests the mascot and the app's rules, and the Worker over HTTP and WebSocket in `workerd` |
| `pnpm test:e2e` | Tests the running app in phone and desktop browsers |
| `pnpm deploy:dry-run` | Builds and checks both deployments without credentials or uploads |
| `pnpm flow-map` | Photographs the running app and draws every flow in one page, `apps/web/flow-map/output/pingo-flow-map.html` |
| `pnpm motion` | Plays every gesture and moment at <http://localhost:5180/motion-gallery/>. It needs no other server |
| `pnpm deploy:development <secrets file>` | Checks, migrates and deploys. `deploy:production` does the same there |

Install the test browser once with `pnpm --filter @pingo/web exec playwright install chromium`. The browser tests use ports 5199 and 5200. Set `PINGO_E2E_PORT` to change the first. The capture and work browser tests run on a build of the web app, because the development server has no service worker.

## Layout

- `apps/web` is the browser app and the deployable project. It holds `cloudflare.config.ts` and `vite.config.ts` because the Cloudflare Vite plugin reads its configuration from the folder that contains `index.html`. `src/notes/note-sync.ts` owns saving and the live connection. `src/this-browser.ts` decides whether this browser may keep anything on the device, and `src/notes/note-store.ts` keeps it. `src/entry` has the screens before the notes: whose device it is, the sign-in and the QR code of a work computer. `src/browsers` has the answer to that code, the notice about a new device and the list of who has access. `src/work-app.ts` is all that a work browser shows. `src/moves` moves the cards and rows from where they were, and its `plan-moves.ts` says what may move. `src/motion.ts` reads the durations and curves that `src/styles.css` defines for every movement. `motion-gallery` is the local page of `pnpm motion`, and a build that reaches it fails.
- `apps/worker` is the Worker and the Durable Object that holds each owner's data. `src/access.ts` alone decides what a session may read and write. `src/session.ts` marks a work browser, which can never become a personal one. `src/work-requests.ts` holds what work computers ask for. `src/login-routes.ts` lists the only Better Auth routes that are served. `src/site.ts` renders the public pages. `src/sign-up.ts` decides who may open an account, `src/usage.ts` limits what a person keeps and saves, and `src/departure.ts` deletes an account. The numbers of every limit are in `apps/web/limits.ts`.
- `packages/mascot` is [Pingo's living face](packages/mascot/README.md): his gestures, his movement and the rule that only one of him moves. It depends on no framework and nothing of the app, so any page can use it. `apps/web/src/mascot` puts it on the app's screens, and loads what moves him only after the editor accepts text.
- `packages/domain` has the schemas, the HTTP contract and the live events both sides share.

## Environments

`cf` modes select the deployment. Each one has its own Worker, Durable Objects and identity database.

| Mode | Address | Worker | Identity database |
| --- | --- | --- | --- |
| `development` | `dev.pingonotes.com` | `pingo-dev` | `pingo-identity-dev` |
| `production` | `app.pingonotes.com` | `pingo` | `pingo-identity` |

To create the accounts and credentials a deployment needs, deploy it, and watch the free plan, follow the [setup guide](docs/setup.md).

## Dependencies

Versions are exact. Update them on purpose, together with the lockfile. Keep `effect` and every `@effect/*` package on the same version. `effect/ui` is experimental and can change in a patch release.

The QR code is drawn in the browser by [lean-qr](https://github.com/davidje13/lean-qr), under the MIT license, so no other service sees what it holds.

The interface font is [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next), served from this repository under the [SIL Open Font License](apps/web/src/fonts/LICENSE).
