# Publish Pingo

How the app and the landing page get a new version, how to go back, and how to replace the Cloudflare token. A deployment that does not exist yet needs its accounts and secrets first: see the [setup guide](setup.md). Limits and commands below were checked on **2026-12-22**, with `cf` 1.2.0. Replace `pingonotes.com` with your own domain.

| Branch | Environment | App | Landing page |
| --- | --- | --- | --- |
| `dev` | `development` | `dev.pingonotes.com`, Worker `pingo-dev` | `site-dev.pingonotes.com`, Worker `pingo-site-dev`. It asks search engines to stay away |
| `main` | `production` | `app.pingonotes.com`, Worker `pingo`. [On hold until you turn it on](#turn-the-app-on-in-production) | `pingonotes.com`, Worker `pingo-site`. `www.pingonotes.com` leads to it |

Work goes to `dev` first and is tried there. Merging `dev` into `main` publishes it in production.

## From GitHub

A push to `dev` or `main` starts [`publish.yml`](../.github/workflows/publish.yml). No other branch publishes, and neither does a pull request. It does this in order and stops at the first problem:

1. Finds what changed in the app and in the page since each was last published from GitHub. Only what changed is published. The first lines of the run say what it decided and why.
2. Runs every check of a pull request, unless the pull request that was just merged passed them on exactly these files. They run for a direct push, a run by hand, a branch that was behind `main`, and when something from before is still waiting to go out, such as after a run that failed.
3. Builds, and checks the build. For the app, it then applies the migrations that are missing, before the new Worker.
4. Uploads what it built, and checks what is online. The app must open, keep every answer from somebody without a session, and lead to Google. For up to three minutes two versions can answer, so it asks again until all answers come from this commit. Data for somebody without a session fails the run at once.

Runs of one branch wait for each other, so two pushes publish in order, and none is stopped halfway. When a run fails, its changes are still there for the next one to publish. A check that fails **after** the upload leaves the new version online: look at it, and [go back](#go-back-to-an-earlier-version) if you have to.

The app keeps the secrets that its Worker already has. GitHub has none of them. To change one, publish [from a computer](#from-a-computer) with the secrets file.

A change only to a file in the root of the repository or to the workflow does not count as a change of the app or the page. To publish anyway, or to try again:

```sh
gh workflow run publish.yml --ref dev
gh run watch
```

Do not repeat an old run. It refuses once the branch has moved on, because it would bring an old version back.

### Turn the app on in production

The app is **not** published to production until a repository variable says so. Until then a push to `main` publishes only the page. The run works, and says that the app is on hold.

```sh
gh variable set APP_IN_PRODUCTION --body on     # from now on
gh workflow run publish.yml --ref main          # and publish it now

gh variable delete APP_IN_PRODUCTION            # on hold again
```

The variable alone publishes nothing. If you leave the second command out, the next push to `main` publishes everything that waited. Only `on` turns it on. It is also in **Settings > Secrets and variables > Actions > Variables**. It does not stop `pnpm deploy:production` on a computer.

Read [before each deployment](backup.md#prepare-the-terminal) first when production holds real notes.

## From a computer

Log in to Cloudflare once, as in the [setup guide](setup.md#1-cloudflare-cli). Commit first: the version is named after the commit.

```sh
pnpm check
pnpm deploy:development        # the app. deploy:production for the other one
pnpm deploy:site development   # the page. Or production
```

Each command builds, checks the build, uploads exactly that and checks what is online. It never asks anything, so it does the same in a terminal and in a script.

The app keeps the secrets it has. To set or change them, name the file: `pnpm deploy:development .local/pingo/secrets/development.env`. The first deployment needs it, and only with it does the command create a database that is missing.

**An address never moves by accident.** If the Worker does not have one of its addresses yet, the command publishes nothing, says where each address is now, and prints the option that takes it. This is how the first publication goes, and later ones need no option:

```sh
pnpm deploy:site production --take pingonotes.com --take www.pingonotes.com
```

The rule is the same in GitHub, so a push cannot take an address from another Worker. The app does not use the root of the domain, so it cannot take it at all.

To check what is online again without publishing, stay on the published commit:

```sh
pnpm --filter @pingo/web run build production     # @pingo/site for the page
pnpm --filter @pingo/web run check-live production
```

A new address can take some minutes to get its certificate. If this computer asked for the address before it existed, it can also remember for 30 minutes that there was none, and the check says `could not be reached (ENOTFOUND)`. Neither means that the publication failed. Check again later.

## Go back to an earlier version

This restores the code in seconds, without a build, and **changes no data**. For the app, read [what the version before does with newer data](backup.md#go-back-to-the-version-before) first: migrations only add, so it works, but Trash, the archive and labels may not show.

Find the version by its commit, then send everyone to it. A version from before 2026-12-23 of the app has no commit, only a time.

```sh
cd apps/web                    # the same for the page: apps/site
WORKER=pingo                   # pingo-dev, pingo-site or pingo-site-dev
pnpm exec cf workers versions list --worker $WORKER \
  | jq -r '.[] | [.created_on, .annotations["workers/tag"], .id] | @tsv'
pnpm exec cf workers deployments create --worker $WORKER --strategy percentage \
  --versions '[{"version_id":"<version>","percentage":100}]' > /dev/null
curl -sI https://app.pingonotes.com/ | grep -i x-pingo-commit
```

The full answers of `cf` have email addresses and IDs, so keep them out of logs. The last command shows which commit is online. Cloudflare keeps the [100 most recent versions](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) for this.

The next change of the same app or page on that branch publishes over it, and so does a run by hand. Revert or fix the problem there first. To keep the app of production where it is meanwhile, [put it on hold](#turn-the-app-on-in-production).

## Give the main address back to the app

For when the page has to leave `pingonotes.com`. The app's Worker still has the plain public pages, and this gives it the address without uploading a new version of the app. In the rehearsal no request failed.

1. Stop the publications: `gh workflow disable publish.yml`. The next one of the app would leave the address without a Worker.
2. In `apps/web/deployments.ts`, give production its old list: `` domains: [`app.${DOMAIN}`, DOMAIN] ``. Do not commit it.
3. Build, and send only the addresses. Answer yes when `cf` asks about `pingonotes.com`:

   ```sh
   cd apps/web
   pnpm exec cf build --mode production
   pnpm exec cf workers triggers deploy --prebuilt --mode production
   ```

4. Discard the change with `git restore deployments.ts`.
5. Open `/`, `/privacy` and `/terms` on `pingonotes.com`, and sign in on `app.pingonotes.com`.

Leave `www` where it is: it leads to the main address, whoever has it.

To return to the page, run `pnpm deploy:site production --take pingonotes.com` and then `gh workflow enable publish.yml`.

## Protect `main`

Once per repository, by an administrator. After it, `main` only changes through a pull request whose three jobs of [`ci.yml`](../.github/workflows/ci.yml) passed. Nobody pushes to it, rewrites it or deletes it, administrators included. The jobs always run and report. Inside them, only what the change affects is tested.

```sh
gh api repos/{owner}/{repo}/rulesets --method POST --input - <<'JSON'
{
  "name": "main",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["refs/heads/main"], "exclude": [] } },
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    {
      "type": "pull_request",
      "parameters": {
        "required_approving_review_count": 0,
        "dismiss_stale_reviews_on_push": false,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": false
      }
    },
    {
      "type": "required_status_checks",
      "parameters": {
        "strict_required_status_checks_policy": false,
        "required_status_checks": [
          { "context": "checks", "integration_id": 15368 },
          { "context": "browser", "integration_id": 15368 },
          { "context": "site-browser", "integration_id": 15368 }
        ]
      }
    }
  ]
}
JSON
```

15368 is GitHub Actions itself, so no other app can report these checks. A job that gets another name in `ci.yml` has to change here too, or every pull request waits for the old one. No approval is asked for, because GitHub does not let anybody approve their own pull request.

## Replace the token

GitHub publishes with a Cloudflare token that **expires on 2027-12-22**. It is in two GitHub environments, `production` for `main` and `development` for `dev`, as `CLOUDFLARE_API_TOKEN`. `CLOUDFLARE_ACCOUNT_ID` is next to it and does not change. Both are secrets, so GitHub hides them in logs, and only the step that uploads gets them.

Both environments have **the same token** today. So someone who can push to `dev` could change the workflow there and publish with it, in production too, whatever the switch says. Give push access to `dev` only to people who may publish.

1. Create a token in **Manage account > Settings > Access management > Account API tokens**. [This link](https://dash.cloudflare.com/?to=/:account/api-tokens&permissionGroupKeys=%5B%7B%22key%22%3A%22workers_scripts%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22d1%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22workers_routes%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22zone%22%2C%22type%22%3A%22read%22%7D%2C%7B%22key%22%3A%22account_settings%22%2C%22type%22%3A%22read%22%7D%5D&name=Pingo%20production) fills in the permissions. Compare them with this table, and limit those of the zone to `pingonotes.com`:

   | Scope | Permission | For |
   | --- | --- | --- |
   | Account | Workers Scripts, edit | Uploading, and knowing who has an address |
   | Account | D1, edit | Finding and migrating the app's database |
   | Account | Account Settings, read | Not used by the page |
   | Zone | Workers Routes, edit | Connecting the addresses |
   | Zone | Zone, read | Not used by the page |

2. Give it to both environments. Each command asks for the value, which keeps it out of the shell history:

   ```sh
   gh secret set CLOUDFLARE_API_TOKEN --env production
   gh secret set CLOUDFLARE_API_TOKEN --env development
   ```

3. Publish with it, first `gh workflow run publish.yml --ref dev` and then `--ref main`.
4. Only after both work, delete the old token in Cloudflare. Write the new date here.

## Once: count visits only on the landing page

Cloudflare adds its Web Analytics script to [every page of the domain by default](https://developers.cloudflare.com/web-analytics/get-started/), the app included. The Free plan [has no rules](https://developers.cloudflare.com/web-analytics/limits/) to leave the app out. So the page brings the script itself, and Cloudflare must add none:

1. In the dashboard, open **Web Analytics > Manage site** for the domain, choose **Enable with JS Snippet installation** and select **Update**.
2. The snippet shown there has a `token`, which is public. For your own copy, put it in `COUNTER_SITE` of `apps/site/src/visits.ts`.

This was done for `pingonotes.com` on 2026-12-24. To see that Cloudflare adds nothing, this must print `0`:

```sh
curl -s -A 'Mozilla/5.0' -H 'accept: text/html' https://app.pingonotes.com/ | grep -c cloudflareinsights
```

This way also counts visitors from the European Union, whom the automatic one left out. The privacy page of the app says what is counted, so change both together.
