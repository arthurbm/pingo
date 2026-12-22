# Publish the landing page

How `pingonotes.com` gets a new version, how to go back, and how to replace the Cloudflare token. The app has its own steps in the [setup guide](setup.md#6-deploy). Limits and commands below were checked on **2026-12-22**, with `cf` 1.2.0. Replace `pingonotes.com` with your own domain.

| Deployment | Address | Worker |
| --- | --- | --- |
| `development` | `site-dev.pingonotes.com`, which asks search engines to stay away | `pingo-site-dev` |
| `production` | `pingonotes.com`, and `www.pingonotes.com` leads to it | `pingo-site` |

## Once: turn off Cloudflare's own analytics

Cloudflare adds its Web Analytics script to every page it sends to a browser, and [that is on by default](https://developers.cloudflare.com/web-analytics/get-started/). Pingo has no analytics, and its content policy stops the script before it loads. What stays is an error in the console of every visitor. In the dashboard, open **Web Analytics > Manage site** for the domain and choose **Disable**. This also covers the app.

`Cache-Control: no-transform` would stop it from this repository, but Cloudflare then also [stops compressing the page](https://developers.cloudflare.com/speed/optimization/content/compression/). Tried on `site-dev` on 2026-12-22: the script was gone, and the page went from 24 KB to 98 KB.

To see whether it is off, this must print `0`:

```sh
curl -s -A 'Mozilla/5.0' -H 'accept: text/html' https://pingonotes.com/ | grep -c cloudflareinsights
```

## From GitHub

A push to `main` publishes to production. [`publish.yml`](../.github/workflows/publish.yml) does this in order and stops at the first problem:

1. Finds what changed since the last run that worked. The page is published only when one of its own files, a package it uses or one of its dependencies changed.
2. Runs every check of a pull request, for the same commit and that same range.
3. Builds, uploads what it built, and checks the live page for up to a minute.

Runs wait for each other, so two pushes publish in order. GitHub gives the `production` credentials only to `main`, and a pull request gets none. The `development` environment gives **the same Cloudflare token** to `dev`. So someone who can push to `dev` could change the workflow there and publish with it, in production too. Give push access to `dev` only to people who may publish.

A change only to a file in the root of the repository or to the workflow does not count as a change of the page. To publish anyway, or to try again:

```sh
gh workflow run publish.yml --ref main
gh run watch
```

Do not repeat an old run. It refuses once `main` has moved on, because it would bring an old version back.

## From a computer

Log in to Cloudflare once, as in the [setup guide](setup.md#1-cloudflare-cli). Commit first: the version is named after the commit.

```sh
pnpm check
pnpm deploy:site development
pnpm deploy:site production
```

Each command builds, checks the build, uploads exactly that and checks the live page. It never asks anything, so it does the same in a terminal and in a script.

**An address never moves by accident.** If the Worker does not have one of its addresses yet, the command publishes nothing, says where each address is now, and prints the option that takes it. This is how the first publication goes, and later ones need no option:

```sh
pnpm deploy:site production --take pingonotes.com --take www.pingonotes.com
```

The rule is the same in GitHub, so a push cannot take an address from another Worker.

To check the live page again without publishing, stay on the published commit:

```sh
pnpm --filter @pingo/site build
pnpm --filter @pingo/site check-live production
```

A new address can take some minutes to get its certificate. If this computer asked for the address before it existed, it can also remember for 30 minutes that there was none, and the check says `could not be reached (ENOTFOUND)`. Neither means that the publication failed. Check again later.

## Go back to an earlier version

This restores the page and its Worker in seconds, without a build. Find the version by its commit, then send everyone to it:

```sh
cd apps/site
pnpm exec cf workers versions list --worker pingo-site \
  | jq -r '.[] | [.created_on, .annotations["workers/tag"], .id] | @tsv'
pnpm exec cf workers deployments create --worker pingo-site --strategy percentage \
  --versions '[{"version_id":"<version>","percentage":100}]'
curl -sI https://pingonotes.com/ | grep -i x-pingo-commit
```

The full answer of `versions list` has email addresses, so keep it out of logs. The last command shows which commit is online. Cloudflare keeps the [100 most recent versions](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) for this.

The next change of the page on `main` publishes over it. Revert or fix the problem there first.

## Give the main address back to the app

For when the page has to leave `pingonotes.com`. The app's Worker still has the plain public pages, and this gives it the address without uploading a new version of the app. In the rehearsal no request failed.

1. In `apps/web/deployments.ts`, give production its old list: `` domains: [`app.${DOMAIN}`, DOMAIN] ``. Do not commit it.
2. Build, and send only the addresses. Answer yes when `cf` asks about `pingonotes.com`:

   ```sh
   cd apps/web
   pnpm exec cf build --mode production
   pnpm exec cf workers triggers deploy --prebuilt --mode production
   ```

3. Discard the change with `git restore deployments.ts`.
4. Open `/`, `/privacy` and `/terms` on `pingonotes.com`, and sign in on `app.pingonotes.com`.

Leave `www` where it is: it leads to the main address, whoever has it. From then on a push to `main` fails before it uploads anything, because another Worker has the address. To stop those runs, use `gh workflow disable publish.yml`.

To return to the page, run `pnpm deploy:site production --take pingonotes.com`.

## Replace the token

GitHub publishes with a Cloudflare token that **expires on 2027-12-22**. It is in two GitHub environments, `production` for `main` and `development` for `dev`, as `CLOUDFLARE_API_TOKEN`. `CLOUDFLARE_ACCOUNT_ID` is next to it and does not change. Both are secrets, so GitHub hides them in logs.

1. Create a token in **Manage account > Settings > Access management > Account API tokens**. [This link](https://dash.cloudflare.com/?to=/:account/api-tokens&permissionGroupKeys=%5B%7B%22key%22%3A%22workers_scripts%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22d1%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22workers_routes%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22zone%22%2C%22type%22%3A%22read%22%7D%2C%7B%22key%22%3A%22account_settings%22%2C%22type%22%3A%22read%22%7D%5D&name=Pingo%20production) fills in the permissions. Compare them with this table, and limit those of the zone to `pingonotes.com`:

   | Scope | Permission | For |
   | --- | --- | --- |
   | Account | Workers Scripts, edit | Uploading, and knowing who has an address |
   | Account | D1, edit | The app's database, not used by the page |
   | Account | Account Settings, read | Not used by the page |
   | Zone | Workers Routes, edit | Connecting the addresses |
   | Zone | Zone, read | Not used by the page |

2. Give it to both environments. Each command asks for the value, which keeps it out of the shell history:

   ```sh
   gh secret set CLOUDFLARE_API_TOKEN --env production
   gh secret set CLOUDFLARE_API_TOKEN --env development
   ```

3. Publish with it: `gh workflow run publish.yml --ref main`.
4. Only after that run works, delete the old token in Cloudflare. Write the new date here.
