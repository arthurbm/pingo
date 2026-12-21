# Authenticate with Better Auth and D1

Use [Better Auth in the Worker](https://better-auth.com/docs/guides/cloudflare) from the invite-only pilot onward. Its [native D1 binding](https://better-auth.com/blog/1-5#cloudflare-d1-support) stores identity data and sessions. We accept operating the login flow, email delivery and schema migrations to control sign-in and renewal across personal and managed browsers.

## Considered options

- Cloudflare Access handled sign-in and email delivery. Its independent login lifetime added another prompt outside the application's control. This decision replaces that identity provider assumption in [ADR 0003](0003-restricted-sessions.md). The per-session authorization policy still applies.
- A Drizzle adapter would introduce an additional schema and migration workflow. Start with the direct binding and reviewed SQL migrations. Reconsider if relational data outside authentication warrants it.

## Consequences

- D1 holds users, accounts, sessions, verification data and enrolled credentials. Keep the [per-owner Durable Object](0001-cloudflare-durable-object-sqlite.md) authoritative for notes, collections, labels, grants and live updates.
- Require a valid identity and an approved Pingo **Session**. Refreshing the login cannot extend an absolute restricted grant. Deny access to notes and privileged account operations while approval is pending. An ordinary Better Auth session can list and revoke other sessions, so expose only sign-in, callback, PIN, current session and sign-out routes. Serve other account actions through Pingo endpoints that require a trusted **Session**.
- Test revocation across both stores and already-open connections. Verify deployment with a local identity store before promising Docker parity. Follow [browser enrollment](0003-restricted-sessions.md) and the [pilot sign-in decision](0005-pilot-sign-in.md).
