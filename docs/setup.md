# Operator setup

Accounts, email and credentials that Pingo needs outside the repository. Product facts and limits below were checked on **2026-12-21**. Check the linked sources again before relying on them.

Replace `pingonotes.com` with your own domain. Never put account, zone or project IDs, personal addresses or secret values in commits, issues, logs or screenshots.

| Environment | Origin | Google Cloud project | Credentials file |
| --- | --- | --- | --- |
| Local | `http://localhost:5173` | None, Google is emulated | None |
| Development | `https://dev.pingonotes.com` | Development | `development.env` |
| Production | `https://app.pingonotes.com` | Production | `production.env` |

## 1. Cloudflare CLI

You need a Cloudflare account that holds the domain as an active zone, and Node with pnpm. The commands use `cf` 1.3.0. Once the project pins `cf`, use that version.

```sh
pnpm dlx cf@1.3.0 auth login
pnpm dlx cf@1.3.0 auth whoami
pnpm dlx cf@1.3.0 zones list
```

Continue only if the domain is listed as `active`. `auth whoami` and `zones list` print addresses and IDs, so do not paste their output anywhere public.

## 2. Email sending

### Onboard the domain

```sh
pnpm dlx cf@1.3.0 -z pingonotes.com email-sending subdomains preview --name pingonotes.com
pnpm dlx cf@1.3.0 -z pingonotes.com email-sending subdomains create --name pingonotes.com
```

The preview changes nothing. It lists the records and any conflict. `create` adds them:

- three `MX` records and an SPF `TXT` record on `cf-bounce`
- a DKIM `TXT` record on `cf-bounce._domainkey`
- a DMARC `TXT` record on `_dmarc` with `p=reject`, only when the domain has none

`p=reject` also applies to any other service that sends as this domain. [Review the policy](https://developers.cloudflare.com/email-service/configuration/domains/) before adding one.

### Verify a destination

```sh
pnpm dlx cf@1.3.0 email-routing addresses create --email <address>
pnpm dlx cf@1.3.0 email-routing addresses list
```

Cloudflare emails a confirmation link, and the owner of the address must open it. The login address of the Cloudflare account was verified at once without a link.

### Send a test

```sh
pnpm dlx cf@1.3.0 email-sending send \
  --from-address login@pingonotes.com --from-name Pingo \
  --to-address <verified address> \
  --subject "Pingo: sending test" --text "Sending works."
```

The API refuses with code `10203` (`sending_disabled`) while the new domain is syncing. That took about two minutes. A result of `queued` means accepted, not delivered. Confirm delivery in **Compute > Email Service > Email Sending > the domain > Activity log**.

### Free plan limits

| Limit | Workers Free |
| --- | --- |
| Recipients | [Only verified destination addresses in the account](https://developers.cloudflare.com/email-service/platform/limits/#verified-destination-addresses) |
| Price and monthly quota | [Free, with no quota for verified destinations](https://developers.cloudflare.com/email-service/platform/pricing/) |
| Daily limit | [Does not count verified destinations. Per-zone rate and burst limits still apply](https://developers.cloudflare.com/email-service/platform/limits/#daily-sending-limits), without a published number |
| Verified destinations | [200 per account](https://developers.cloudflare.com/email-service/platform/limits/#email-routing-limits) |
| One message | [50 recipients, 25 MiB, 998-character subject, 16 KB of headers](https://developers.cloudflare.com/email-service/platform/limits/#email-content-limits) |

**What this means for work PINs.** An invited person cannot receive a PIN until their address is a verified destination. The refusal was tested: a send to an unverified address returned code `10208`, which a Worker sees as `E_RECIPIENT_PLAN_RESTRICTED`. There are two ways forward:

- **Stay on the free plan.** The operator adds each invited address, and that person opens Cloudflare's confirmation link once. This suits a small pilot.
- **Move to Workers Paid.** It sends to anyone and [includes 3,000 emails a month, then costs $0.35 per 1,000](https://developers.cloudflare.com/email-service/platform/pricing/). This is a purchase for the owner to decide.

A PIN request must give the same answer whether or not delivery is possible. The Worker logs each refusal as `pin_send_failed` with the code, without the address or the PIN. If an invited person receives nothing, look for that line in the Worker logs.

Locally nothing is sent. `pnpm dev` writes each message to `apps/web/.cloudflare/tmp/email`.

## 3. Google Cloud projects

Repeat this section for each environment. Pick one Google account and use it for both projects and for the domain check in section 4. Do not link a billing account.

1. [Create a project](https://console.cloud.google.com/projectcreate), named `Pingo Dev` or `Pingo`.
2. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview) in that project and select **Get started**. Name the app `Pingo`, choose a support email, choose the **External** audience and enter a contact email. The last step asks you to accept the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy). Only the owner can agree to it or authorize someone to do so.
3. Under **Data access**, select **Add or remove scopes** and tick only `userinfo.email` and `openid`. Select **Update**, then **Save** at the bottom of the page.
4. Under **Clients**, create a **Web application** client with the values below. JavaScript origins are for browser code that calls Google directly. The Worker runs this flow, so the redirect URI is the setting that matters.
5. In the dialog that follows, select **Download JSON**. Google [shows the full secret once](https://support.google.com/cloud/answer/15549257). Move `client_id` and `client_secret` into the [credentials file](#5-credentials) and delete the download.
6. Under **Branding**, check that `pingonotes.com` is an authorized domain. Creating the client adds it.

| Project | JavaScript origins | Redirect URIs |
| --- | --- | --- |
| Development | `https://dev.pingonotes.com` | `https://dev.pingonotes.com/api/auth/callback/google` |
| Production | `https://app.pingonotes.com` | `https://app.pingonotes.com/api/auth/callback/google` |

To confirm that billing is off, open [Billing](https://console.cloud.google.com/billing/linkedaccount) in each project. It should say that the project has no billing account.

### Testing or production

An app can stay in **Testing** while it requests only the email address. For that scope Google [skips the tester list, the warning screen and the seven-day expiry](https://support.google.com/cloud/answer/15549945). Pingo enforces invitations itself, so this does not decide who gets in.

**Publish app** stays disabled until **Branding** is complete. An external app in production needs [public home page and privacy policy links](https://support.google.com/cloud/answer/15549049). Google shows its name or logo to everyone only after brand verification, and that needs the domain check in section 4. Publish after the public pages exist.

## 4. Domain ownership

Google requires an [owner or editor of the Cloud project](https://support.google.com/cloud/answer/13464321) to verify the domain, so use the account from section 3.

1. In [Search Console](https://search.google.com/search-console), add a **Domain** property for `pingonotes.com`. Google detects Cloudflare and offers to connect to your DNS account. Change **Instructions for** to **Any DNS provider** instead, which needs no access. Copy the `google-site-verification` value.
2. Add it at the root of the zone:

   ```sh
   pnpm dlx cf@1.3.0 -z pingonotes.com dns records create \
     --body '{"type":"TXT","name":"pingonotes.com","content":"\"google-site-verification=<value>\"","ttl":1}'
   ```

3. Wait until `dig +short TXT pingonotes.com` shows the value, then select **Verify**. This took less than a minute with Cloudflare DNS.

[Keep the record](https://support.google.com/webmasters/answer/9008080). Removing it ends the verification.

## 5. Credentials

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

## 6. Deploy

This is the app. The page at `pingonotes.com` has [its own guide](publish.md).

Run every check first. Deploy development, look at it, then deploy production.

```sh
pnpm check
pnpm deploy:development .local/pingo/secrets/development.env
pnpm deploy:production .local/pingo/secrets/production.env
```

Each command can be repeated. It does this in order and stops at the first problem:

1. Builds the Worker and checks the result. It refuses the development identity, the emulated Google and the settings of another environment.
2. Creates the identity database if the account has none with that name, and applies the migrations that are missing.
3. Uploads exactly the files it checked, with the secrets, and connects the domains.

Database IDs stay out of the repository, because the commands find each database by name. A migration runs before the new Worker, so it must also suit the Worker that is still live: only add tables and columns, and remove them in a later deployment. The Durable Objects migrate themselves when they start.

To check a deployment without signing in:

```sh
curl -s -o /dev/null -w '%{http_code}\n' https://dev.pingonotes.com/api/browser                  # 401
curl -s -o /dev/null -w '%{http_code}\n' https://dev.pingonotes.com/api/auth/sign-up/email       # 404
curl -s -o /dev/null -w '%{http_code}\n' -b pingo-dev-owner=dev https://dev.pingonotes.com/api/browser  # 401
```

## 7. Invite people

```sh
pnpm invite development <email>
pnpm invite production <email>
```

The address must be the one of the person's Google account. It must be a Gmail or Google Workspace address, because for any other one Google cannot vouch that the person still owns it. Nothing is sent, so tell them yourself to open the app.

The first Google account that signs in with that address keeps the invitation. Inviting again changes nothing and says whether the person already joined.
