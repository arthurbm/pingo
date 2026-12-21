# Hosting and access

Identity and session durations checked 2026-12-21

## Private pilot

Run two environments on the [dedicated domain](#custom-domain). Production uses the `app` subdomain and holds real notes. Development uses localhost and a `dev` subdomain with sample notes. Give each its own Worker, Durable Objects, D1 database, secrets and Google credentials, because a subdomain alone does not separate data. Disable the [`workers.dev`](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) route.

Use the [Better Auth and D1 decision](../adr/0004-better-auth-d1.md). Require an approved **Session** on every protected data route and live connection. Deny unapproved origins, preview URLs and unintended hostnames. Test expiry and revocation with an open socket, a new HTTP request and a reconnect.

## Identity and browser permissions

**Independent lifetimes.** Check the authenticated account and the [Pingo Session](../adr/0003-restricted-sessions.md). An unapproved browser gets no private data. The trusted device approves specific **Collections** for 8 hours, 30 days or 90 days. Expiry requires fresh approval. Neither login renewal nor reconnecting can extend or widen a grant. Revoking a session must stop incoming and outgoing operations.

**Enrollment.** Follow [ADR 0003](../adr/0003-restricted-sessions.md). Consume the verified invitation once when the owner explicitly activates the first personal browser. Test simultaneous attempts and a later sign-in after all sessions expire. Neither may repeat first activation. Work access must function without passkeys.

**Recovery.** Follow [ADR 0005](../adr/0005-pilot-sign-in.md). [Google account recovery](https://support.google.com/accounts/answer/7682439) restores access to Google. To replace the last trusted browser, require the linked identity and a separately stored [single-use recovery code](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html). Revoke old sessions and grants, close live connections, activate the replacement explicitly and issue a new code. Losing both the code and all trusted browsers would prevent self-service recovery. A fresh email challenge is easier but puts recovery in the same account for Gmail users. [Google account selection](https://developers.google.com/identity/openid-connect/openid-connect) can reuse an existing login.

### Google sign-in and work PINs

- For personal browsers, configure the [Better Auth Google provider](https://better-auth.com/docs/authentication/google) with basic identity scopes. Register the exact HTTPS callback on the stable pilot host at `/api/auth/callback/google`. [Production OAuth policy](https://developers.google.com/identity/protocols/oauth2/policies) requires a public homepage on a verified domain with terms and privacy links.
- Enforce invitations in Pingo. [Google Testing](https://support.google.com/cloud/answer/15549945?hl=en) exempts basic sign-in from its tester list. [Validate OAuth identities](https://better-auth.com/docs/concepts/oauth#validate-oauth-user-info) before creation, linking or sign-in. Bind the invited owner to the provider and stable [Google subject](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token). Verify control of outside addresses separately when Google cannot establish current ownership. Disable [implicit email linking](https://better-auth.com/docs/concepts/users-accounts#disable-implicit-linking).
- For managed browsers, configure [email OTP](https://better-auth.com/docs/plugins/email-otp) with `disableSignUp` on existing accounts. Read the PIN on the phone. Keep this sign-in restricted to requesting approval. Verify that it cannot activate a personal browser, change credentials or initiate privileged recovery. This option requires an email sender. Test a forwarded PIN and a rejected request.

### Desktop QR sign-in study

**Deferred.** The browser's [cross-device passkey option](https://fidoalliance.org/passkeys/) uses Bluetooth Low Energy for proximity. Assume the work browser may block it. Use the same approval checks for any future QR option.

**Approval.** In a trusted Pingo session, show the requesting browser, a matching code, the approved collections and the absolute expiry. Require explicit approval of this request. Keep the desktop session separate from the phone. Deny collection names, counts, credential enrollment, account changes and session approval before authorization. Test refusal, replay, timeouts, mismatched accounts and revocation while connected.

**Alternative considered.** [Better Auth Device Authorization](https://better-auth.com/docs/plugins/device-authorization) can display a QR code. The [1.7.31 implementation](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/better-auth/src/plugins/device-authorization/routes.ts) issues a session token. It does not enforce Pingo collection restrictions. [RFC 10027](https://datatracker.ietf.org/doc/html/rfc10027#section-6.2.1.5) cautions against the device grant for sensitive resources. Avoid transferring a personal session through a [one-time token](https://better-auth.com/docs/plugins/one-time-token), which is tied to the issuing session. No QR flow has been deployed or tested on a managed browser.

### Pilot identity options

**Chosen.** Use [Better Auth in the Worker](https://better-auth.com/docs/guides/cloudflare) and the native binding. Verify these details during the implementation trial.

- **Identity.** [Better Auth accepts a D1 binding directly](https://better-auth.com/blog/1-5#cloudflare-d1-support). Use D1 for users, accounts, sessions and verification data. Start with [versioned SQL migrations](https://developers.cloudflare.com/d1/reference/migrations/) and review the [generated schema](https://better-auth.com/docs/concepts/database). Revisit the [Drizzle adapter](https://better-auth.com/docs/adapters/drizzle) if application-owned relational queries justify the extra schema and migration tooling.
- **Per-owner data.** Retain [ADR 0001](../adr/0001-cloudflare-durable-object-sqlite.md). Keep notes, labels, collections, their grants and live updates in the owner’s Durable Object. Derive the owner from a verified session. A revoked login must stop access on open sockets too. Test mismatched identities, partial failures and revocation on reconnect.
- **Access lifecycle.** [Session renewal](https://better-auth.com/docs/concepts/session-management) must never extend the absolute 8-hour, 30-day or 90-day restricted grant. Protect credential enrollment and session management from unapproved or restricted browsers. Recheck the entire set of auth endpoints before enabling plugins.
- **Pilot constraints.** Verify PIN delivery. [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/) requires onboarding a sending domain. [Free sending](https://developers.cloudflare.com/email-service/platform/changelog/) supports verified destinations for testing. Check the paid plan or another provider before sending to arbitrary invitees. Verify the Docker path separately. Test the sending domain and approved sign-in origin before enabling invites.

**Previous Access alternative.** [Access passkeys](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/passkeys/) support optional automatic prompts for returning users. Access handles delivery of login codes and reduces operating work. A passkey can be synchronized, so using the same credential on a new browser does not establish a trusted Pingo **Session** with either provider.

## Custom domain

**Dedicated domain agreed.** The name stays out of this public repository until it is registered. Keep the existing personal DNS unchanged. The product is called Pingo everywhere. The domain only needs to be easy to say. Use a stable `app` subdomain for the PWA, API and Google callback before storing real drafts. Use the root for the public homepage and a verified sender for login codes. [Cloudflare Registrar](https://developers.cloudflare.com/registrar/get-started/register-domain/) uses Cloudflare nameservers. Compare the renewal quote before buying.

**Reaching a managed work browser.** Checked 2026-12-21. The employer's filter is unknown, so test the real computer before relying on it.

- **Age.** Filters can treat any new domain as risky, whatever its extension. Netskope labels a domain [newly registered for 30 days](https://community.netskope.com/real-time-protection-key-policies-72/best-practices-newly-registered-domains-ndrs-7668?fid=72&tid=7668) and recommends isolating or blocking that category. Buy early and serve a real homepage while building.
- **Extension.** Interisle counts [phishing domains per 10,000 registered](https://www.cybercrimeinfocenter.org/phishing-activity-in-tlds-may-april-2026) from May 2025 to April 2026. It lists .org at 29.8, .com at 53.7 and .garden at 1,567.7, fourth worst. .fly opened in [November 2026](https://www.registry.google/domains/fly/), after that period, so it has no figure. .app, .boo and .casa are outside the published top 20 tables, which gives no evidence either way.
- **Shared host.** Attackers [abuse `workers.dev`](https://www.fortra.com/blog/cloudflares-pagesdev-and-workersdev-domains-increasingly-abused-phishing) for phishing, so a filter may distrust it. Prefer the dedicated domain for the work browser trial.
- **If blocked.** Ask the employer's IT team to review the category. Do not design around the block.

**Cutover checks.** Confirm the new callback, HTTPS, sender verification and origin restrictions. Finish syncing local drafts and pending captures on the old origin before switching. Test sign-in and reinstall the PWA on the new origin. Disable the old [workers.dev route](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) and preview URLs for the live Worker.

**Alternative using an existing domain.** Vercel can [remain the registrar](https://vercel.com/docs/domains/managing-nameservers). A [Worker Custom Domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) requires an active Cloudflare zone. Free and Pro require [full DNS setup](https://developers.cloudflare.com/dns/zone-setups/full-setup/). [Partial CNAME setup](https://developers.cloudflare.com/dns/zone-setups/partial-setup/setup/) requires Business or Enterprise. Managing a [separate subdomain zone](https://developers.cloudflare.com/dns/zone-setups/subdomain-setup/) requires Enterprise.

Before switching nameservers, [inventory existing records and wildcard certificates](https://vercel.com/docs/domains/managing-dns-records). Keep Vercel sites **DNS only** so visitors reach Vercel directly. A [reverse proxy](https://vercel.com/docs/security/reverse-proxy) adds a hop and can hide client IPs from Vercel Firewall. Let Cloudflare create the Worker hostname and apply [Pingo sign-in and authorization](../adr/0005-pilot-sign-in.md).

## Deployment options

- **Operator's Cloudflare account.** Follow the [deployment checks](tooling.md#deploying-to-another-cloudflare-account). Review [SQLite quotas](https://developers.cloudflare.com/durable-objects/platform/limits/) before expanding invitations.
- **Self-hosted Docker.** The [official image](https://github.com/cloudflare/workerd/blob/main/docker/README.md) can serve `cf build` output and keep state on a volume. [`workerd`](https://github.com/cloudflare/workerd#readme) supports SQLite-backed Durable Objects and WebSocket hibernation. Clustering and static asset serving are experimental. Before offering Docker support, test authentication, TLS, revocation, upgrades and backup restoration on a single host.

## Single-host test before committing to the backend

Run the same build locally with a persistent volume. Create a synthetic **Note**, restart the container and read it back. Check that another owner cannot read it, a restricted client loses live access after revocation, and a retried capture appears once. Record deployment-specific differences in identity, assets and storage before promising Docker support. Keep cluster operation out of this test.
