# Pingo

A private, real-time inbox for thoughts, prompts and snippets across your devices. It opens on your **Notes**, ready to copy, on a phone also without a connection. **+** starts another one and saves what you type or dictate.

Anyone with a Google account can sign in on any device of theirs. A work computer signs in nowhere: it shows a QR code, and your phone chooses which **Collections** it may see and for how long. **Labels**, pins, an archive and **Trash** keep things in order. Everything can leave as Markdown files, and the account can be deleted with everything in it.

The [product brief](docs/product.md) says what Pingo is for and what comes next. To run your own, follow the [setup guide](docs/setup.md) and the [backup guide](docs/backup.md).

## Run it locally

You need Node.js 24.11 or later and [pnpm](https://pnpm.io/installation) 11. No Cloudflare account is needed.

```sh
pnpm install
pnpm dev
```

Open <http://localhost:5173>. The web app and the Worker reload as you edit. Local data lives in `apps/web/.cloudflare/state`.

Google is emulated, so signing in needs no credentials. Its page offers `ana@example.com` and `bruno@example.com`. To skip the sign-in, set the cookie `pingo-dev-owner=<any name>`: that browser has full access as that owner. Use Chrome or Firefox, because Safari refuses secure cookies on `localhost`.

Neither the emulated Google nor that cookie exists in a deployed Worker. Their code is in `apps/worker/src/dev` and `packages/emulated-google`, only the local server and the tests start there, and a build that reaches it fails.

### The landing page

```sh
pnpm dev:site
```

Open <http://localhost:4321/pt/> or <http://localhost:4321/en/>. The root address needs the Worker, which chooses the language. To see everything as deployed, build and serve it:

```sh
pnpm --filter @pingo/site build
pnpm --filter @pingo/site exec vite preview -c vite.worker.config.ts
```

After changing the word, the first sentence or Pingo's face, run `pnpm --filter @pingo/site preview-images` to photograph the images that chats show for a link.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Starts the app and the Worker on port 5173 |
| `pnpm dev:site` | Starts the landing page on port 4321 |
| `pnpm check` | Runs everything below |
| `pnpm lint` | Checks formatting and lint rules. `pnpm fix` applies the safe fixes |
| `pnpm typecheck` | Generates the Worker types and checks every package |
| `pnpm test` | Tests the mascot, the app's rules and those for publishing, the app's Worker over HTTP and WebSocket in `workerd`, and the page's Worker |
| `pnpm test:e2e -- --all` | Tests the running app and the built landing page in phone and desktop browsers |
| `pnpm deploy:dry-run` | Builds and checks both deployments of the app and of the page, without credentials or uploads |
| `pnpm flow-map` | Photographs the running app, in both themes, and the landing page, and draws every flow in one page, `apps/web/flow-map/output/pingo-flow-map.html` |
| `pnpm motion` | Plays every gesture and moment at <http://localhost:5180/motion-gallery/>. It needs no other server |
| `pnpm deploy:development` | Builds, checks, migrates and publishes the app to development, then checks it live. `deploy:production` does the same there. The first time needs a secrets file |
| `pnpm restore:notes` | Takes the notes of one person back in time, as the [backup guide](docs/backup.md) says |
| `pnpm deploy:site <environment>` | Builds, checks and publishes the landing page to `development` or `production`, then checks it live |

Turborepo runs these for the app and the page. To run one of them for one project, add `--filter=@pingo/site` or `--filter=@pingo/web`. With `--affected`, as in CI, only what changed since `main` runs. The dry run and the browser tests of the page write to the same folders, so do not start both at once.

Install the test browser once with `pnpm --filter @pingo/web exec playwright install chromium`. The page also needs `firefox webkit`. The export test opens the downloaded file with `python3`. Its tests use ports 5210 and 5211, and `PINGO_SITE_PORT` changes the first. The app's use ports 5199 and 5200. Set `PINGO_E2E_PORT` to change the first. The capture and work browser tests run on a build of the web app, because the development server has no service worker.

## Layout

- `apps/web` is the browser app and the deployable project. It holds `cloudflare.config.ts` and `vite.config.ts` because the Cloudflare Vite plugin reads its configuration from the folder that contains `index.html`. `src/notes/note-sync.ts` owns saving and the live connection. `src/this-browser.ts` decides whether this browser may keep anything on the device, and `src/notes/note-store.ts` keeps it. `src/entry` has the screens before the notes: whose device it is, the sign-in and the QR code of a work computer. `src/browsers` has the answer to that code, the notice about a new device and the list of who has access. `src/work` is all that a work browser shows. `src/export` makes the ZIP file with every **Note**, in the page. `src/moves` moves the cards and rows from where they were, and its `plan-moves.ts` says what may move. `src/motion.ts` reads the durations and curves that `src/styles.css` defines for every movement. `motion-gallery` is the local page of `pnpm motion`, and a build that reaches it fails.
- `apps/site` is the landing page, in Astro, with a Worker that chooses the language. `src/text` has every sentence in both languages, `src/scenes` one file per scene, `src/motion` all that moves, and `src/settings.ts` what the main button does. It never imports from the app. [ADR 0011](docs/adr/0011-landing-page.md) says why it is separate.
- `apps/worker` is the Worker and the Durable Object that holds each owner's data. `src/access.ts` alone decides what a session may read and write. `src/session.ts` marks a work browser, which can never become a personal one. `src/work-requests.ts` holds what work computers ask for. `src/login-routes.ts` lists the only Better Auth routes that are served. `src/site.ts` renders the public pages. `src/sign-up.ts` decides who may open an account, `src/usage.ts` limits what a person keeps and saves, `src/departure.ts` deletes an account, and `src/receipts.ts` is how a repeated save is recognized. `src/restore` is only in a deployment that takes somebody's notes back in time. The numbers of every limit are in `apps/web/limits.ts`.
- `packages/mascot` is [Pingo's living face](packages/mascot/README.md): his gestures, his movement and the rule that only one of him moves. It depends on no framework and nothing of the app, so the landing page uses it too. `apps/web/src/mascot` puts it on the app's screens, and loads what moves him only after the editor accepts text.
- `packages/theme` has [Pingo's look](packages/theme/README.md): the font, the curves and the Mel colors with the orange drop.
- `packages/publishing` has the rules for publishing both: what changed, who has an address, what a log may show and how long to wait for the new version. [Publish Pingo](docs/publish.md) says how to use them.
- `packages/domain` has the schemas, the HTTP contract and the live events both sides share.

## Environments

`cf` modes select the deployment. Each one has its own Worker, Durable Objects and identity database.

| Mode | Address | Worker | Identity database |
| --- | --- | --- | --- |
| `development` | `dev.pingonotes.com` | `pingo-dev` | `pingo-identity-dev` |
| `production` | `app.pingonotes.com` | `pingo` | `pingo-identity` |

The landing page has its own Workers, and stores nothing:

| Mode | Address | Worker |
| --- | --- | --- |
| `development` | `site-dev.pingonotes.com` | `pingo-site-dev` |
| `production` | `pingonotes.com` and `www.pingonotes.com` | `pingo-site` |

A push to `dev` publishes what changed to development, and a push to `main` to production. The app waits for [one switch](docs/publish.md#turn-the-app-on-in-production) there. [Publish Pingo](docs/publish.md) covers that, publishing from a computer and going back.

To create the accounts and credentials a deployment needs, deploy it for the first time, and watch the free plan, follow the [setup guide](docs/setup.md). To restore something or go back to the version before, follow the [backup guide](docs/backup.md).

## Dependencies

Versions are exact. Update them on purpose, together with the lockfile. Keep `effect` and every `@effect/*` package on the same version. `effect/ui` is experimental and can change in a patch release.

The QR code is drawn in the browser by [lean-qr](https://github.com/davidje13/lean-qr), under the MIT license, so no other service sees what it holds.

The interface font is [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next), served from this repository under the [SIL Open Font License](packages/theme/fonts/LICENSE).
