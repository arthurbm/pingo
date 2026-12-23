# Operator setup

Accounts and credentials that Pingo needs outside the repository. Product facts and limits below were checked on **2026-12-22**. Check the linked sources again before relying on them.

Replace `pingonotes.com` with your own domain. Never put account, zone or project IDs, personal addresses or secret values in commits, issues, logs or screenshots.

| Environment | Origin | Google Cloud project | Credentials file |
| --- | --- | --- | --- |
| Local | `http://localhost:5173` | None, Google is emulated | None |
| Development | `https://dev.pingonotes.com` | Development | `development.env` |
| Production | `https://app.pingonotes.com` | Production | `production.env` |

## 1. Cloudflare CLI

You need a Cloudflare account that holds the domain as an active zone, and Node with pnpm. Run `pnpm install` first. The commands use the `cf` of the project.

```sh
pnpm --filter @pingo/web exec cf auth login
pnpm --filter @pingo/web exec cf auth whoami
pnpm --filter @pingo/web exec cf zones list
```

Continue only if the domain is listed as `active`. `auth whoami` and `zones list` print addresses and IDs, so do not paste their output anywhere public.

Pingo sends no email. An installation from before [ADR 0009](adr/0009-google-alone-and-qr-requests.md) can have Email Sending enabled for the domain. The Worker no longer uses it, and its DNS records can stay.

## 2. Google Cloud projects

Repeat this section for each environment. Pick one Google account and use it for both projects and for the domain check in section 3. Do not link a billing account.

1. [Create a project](https://console.cloud.google.com/projectcreate), named `Pingo Dev` or `Pingo`.
2. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview) in that project and select **Get started**. Name the app `Pingo`, choose a support email, choose the **External** audience and enter a contact email. The last step asks you to accept the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy). Only the owner can agree to it or authorize someone to do so.
3. Under **Data access**, select **Add or remove scopes** and tick only `userinfo.email` and `openid`. Select **Update**, then **Save** at the bottom of the page.
4. Under **Clients**, create a **Web application** client with the values below. JavaScript origins are for browser code that calls Google directly. The Worker runs this flow, so the redirect URI is the setting that matters.
5. In the dialog that follows, select **Download JSON**. Google [shows the full secret once](https://support.google.com/cloud/answer/15549257). Move `client_id` and `client_secret` into the [credentials file](#4-credentials) and delete the download.
6. Under **Branding**, check that `pingonotes.com` is an authorized domain. Creating the client adds it.

| Project | JavaScript origins | Redirect URIs |
| --- | --- | --- |
| Development | `https://dev.pingonotes.com` | `https://dev.pingonotes.com/api/auth/callback/google` |
| Production | `https://app.pingonotes.com` | `https://app.pingonotes.com/api/auth/callback/google` |

To confirm that billing is off, open [Billing](https://console.cloud.google.com/billing/linkedaccount) in each project. It should say that the project has no billing account.

### Testing or production

Anyone can sign in either way. While an app is in **Testing** and requests only `openid` and the email address, Google [skips the tester list, the limit of 100 people, the warning screen and the seven-day expiry](https://support.google.com/cloud/answer/15549945). To check it, sign in with an account that is not on the tester list.

Publish anyway before telling many people. **Testing** describes an app that is not for the public, and until its name is verified Google shows only the domain:

1. Under **Branding**, fill in the [three public links](https://support.google.com/cloud/answer/15549049) and save: home page `https://pingonotes.com`, privacy policy `https://app.pingonotes.com/privacy`, terms `https://app.pingonotes.com/terms`. **Publish app** stays disabled until they are there.
2. Under **Audience**, select **Publish app** and confirm. These scopes [need no review](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview).
3. To show the name and the logo, finish section 3 and then ask for [brand verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification) under **Branding**. The home page must say what the app does and link to the same privacy policy.

The administrator of a workplace or school can still block Pingo for the accounts they manage. Nothing here changes that.

## 3. Domain ownership

Google requires an [owner or editor of the Cloud project](https://support.google.com/cloud/answer/13464321) to verify the domain, so use the account from section 2.

1. In [Search Console](https://search.google.com/search-console), add a **Domain** property for `pingonotes.com`. Google detects Cloudflare and offers to connect to your DNS account. Change **Instructions for** to **Any DNS provider** instead, which needs no access. Copy the `google-site-verification` value.
2. Add it at the root of the zone:

   ```sh
   pnpm --filter @pingo/web exec cf -z pingonotes.com dns records create \
     --body '{"type":"TXT","name":"pingonotes.com","content":"\"google-site-verification=<value>\"","ttl":1}'
   ```

3. Wait until `dig +short TXT pingonotes.com` shows the value, then select **Verify**. This took less than a minute with Cloudflare DNS.

[Keep the record](https://support.google.com/webmasters/answer/9008080). Removing it ends the verification.

## 4. Credentials

[`.env.example`](../.env.example) lists the variable names. Real values live in `.local/pingo/secrets/` in the main checkout, which Git ignores. A linked worktree does not contain that folder.

```sh
umask 077
mkdir -p .local/pingo/secrets && chmod 700 .local/pingo/secrets
for environment in development production; do
  file=".local/pingo/secrets/$environment.env"
  if [ -e "$file" ]; then echo "$environment.env exists, kept"; continue; fi
  cp .env.example "$file" && chmod 600 "$file"
  sed -i "s|^BETTER_AUTH_SECRET=.*|BETTER_AUTH_SECRET=$(openssl rand -base64 32)|" "$file"
done
git check-ignore .local/pingo/secrets/production.env
```

Fill in the Google values with an editor. The last command of the script must print the path. If it prints nothing, stop, because Git would track the file.

Always pair each file with its own environment. Changing `BETTER_AUTH_SECRET` later can sign people out.

## 5. Deploy

This is the first deployment of the app, from a computer. It gives the Worker its secrets and its address. After that, [a push publishes it](publish.md), and the Worker keeps the secrets it has. The page at `pingonotes.com` is in the same guide.

Run every check first. Deploy development, look at it, then deploy production.

```sh
pnpm check
pnpm deploy:development .local/pingo/secrets/development.env --take dev.pingonotes.com
pnpm deploy:production .local/pingo/secrets/production.env --take app.pingonotes.com
```

`--take` connects an address that the Worker does not have yet, and replaces its DNS record if there is one. Later deployments go without it. They need the file only to change a secret.

Each command can be repeated. It does this in order and stops at the first problem:

1. Builds the Worker and checks the result. It refuses the development identity, the emulated Google and the settings of another environment.
2. Refuses to go on if another Worker has the address.
3. Creates the identity database if the account has none with that name, and applies the migrations that are missing. Without a secrets file it never creates one.
4. Uploads exactly the files it checked, and connects the domains. In production that is only `app.`. The root of the domain belongs to the landing page, which is deployed on its own.
5. Checks what is online for up to three minutes: the app opens, nobody without a session gets data, and signing in leads to Google.

Database IDs stay out of the repository, because the commands find each database by name. A migration runs before the new Worker, so it must also suit the Worker that is still live: only add tables and columns, and remove them in a later deployment. The Durable Objects migrate themselves when they start.

To publish from GitHub, the repository needs the [Cloudflare token](publish.md#replace-the-token) in both environments. Create them first, each for one branch only:

```sh
for pair in development:dev production:main; do
  gh api repos/{owner}/{repo}/environments/${pair%:*} --method PUT --input - > /dev/null \
    <<< '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
  gh api repos/{owner}/{repo}/environments/${pair%:*}/deployment-branch-policies -f name=${pair#*:} > /dev/null
  gh secret set CLOUDFLARE_ACCOUNT_ID --env ${pair%:*}
  gh secret set CLOUDFLARE_API_TOKEN --env ${pair%:*}
done
```

Then [protect `main`](publish.md#protect-main).

## 6. Accounts and limits

Anyone whose email address Google verified opens an account by signing in. To cap how many accounts there may be, set `maxAccounts` of a deployment in [`apps/web/deployments.ts`](../apps/web/deployments.ts) and deploy. Without it there is no cap. When the cap is reached, a new person reads that Pingo is full for now, and nothing is created for them. Whoever has an account notices nothing.

Two more settings are in the same file: `domains`, and `workAccessSince`, which [ends every work access](backup.md#end-every-work-access) given before a moment.

The limits per address and per person are all in [`apps/web/limits.ts`](../apps/web/limits.ts). [ADR 0010](adr/0010-open-sign-up.md) says why they are far above normal use.

## 7. Watch the free plan

Everyone shares the daily quota of the Cloudflare account. These are the Free limits on **2026-12-22**:

| What | Limit | Source |
| --- | --- | --- |
| Worker requests | 100,000 a day, 10 ms of CPU each | [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) |
| Durable Objects | 100,000 requests, 5 million rows read, 100,000 rows written and 13,000 GB-s a day. 5 GB in total | [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) |
| D1 | 5 million rows read and 100,000 rows written a day. 500 MB per database | [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) |

**What runs out first** is the rows written by the Durable Objects. Each automatic save writes one. The browser saves 0.8 seconds after a pause, and every 5 seconds while somebody types without one. Assume 15 saves a minute and 15 minutes of writing a day. A person then takes 225 rows for saves and about 60 for opening the app 20 times, so the plan holds about **350 people who write every day**. With 5 minutes it holds about 740, and with an hour about 100. Opening an account writes 19 rows in D1. Archiving a note, bringing it back or changing its labels writes one row, one more if it was pinned or the label is new. Pinning, moving a pin, and renaming or deleting a label write one each, however many notes have it.

**When something runs out**, it fails until 00:00 UTC. Nothing is charged on the Free plan.

- *Rows written:* nobody can save. What people write stays on their personal devices as pending and goes out by itself later. Opening the app can fail too, because it writes when a browser was last used.
- *Rows read or Durable Object requests:* notes do not load or sync. Personal devices still accept new text.
- *Worker requests:* Cloudflare answers [error 1027](https://developers.cloudflare.com/workers/platform/limits/) instead of the API. An installed app still opens and keeps text.
- *D1:* nobody can sign in, and no browser can prove who it is, so nothing syncs.

**To see the usage**, open the [Cloudflare dashboard](https://dash.cloudflare.com). The Workers overview shows the requests of the day. The Durable Object namespace of `pingo` shows its requests and rows under **Metrics**. The database `pingo-identity` shows its rows under **Metrics**, **Row Metrics**.

**When it gets tight**, set `maxAccounts`, or move to the paid plan. For a flood of requests, Free includes [one rate limiting rule](https://developers.cloudflare.com/waf/rate-limiting-rules/) per zone, which stops an address before it reaches the Worker and its quota. A rule on the path `/api/` with 1,000 requests in 10 seconds is far above what a full office needs.

## 8. Backup, restore and going back

[Its own guide](backup.md) says what Cloudflare keeps, how to restore the notes of one person or the accounts, how to end every work access afterwards, and how to go back to the version before. Read it before the first deployment with real notes, because it starts with what to write down.

People delete their own accounts in the app.
