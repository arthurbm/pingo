# Domain conventions

Read the [shared glossary](../../GLOSSARY.md) before exploring the code. Use its terms in schemas, tests, tickets and discussions. Resolve ambiguous terms against a concrete user scenario before adding a definition.

Read the decisions that apply to the change.

- [Storage and sync](../adr/0001-cloudflare-durable-object-sqlite.md) governs per-person data, live updates and reconnects.
- [Effect and the web prototype](../adr/0002-effect-end-to-end-with-effect-ui.md) governs shared contracts and the frontend evaluation.
- [Restricted Sessions](../adr/0003-restricted-sessions.md) governs permissions, visibility, live connections and revocation.
- [Better Auth and D1](../adr/0004-better-auth-d1.md) governs identity, session storage and the boundary with per-owner data.
- [Google only](../adr/0005-pilot-sign-in.md) governs the sign-in provider.
- [Concurrent edits](../adr/0006-concurrent-edits.md) governs revisions, retries and private conflict copies.
- [Local text on personal browsers](../adr/0007-local-text-on-personal-browsers.md) governs what a browser keeps on the device, and when it goes away.
- [Search in the page](../adr/0008-search-in-the-page.md) governs where matching runs and what it may reach.
- [Google alone and QR requests](../adr/0009-google-alone-and-qr-requests.md) governs how personal devices and work computers get in, and how access ends.
- [Open sign-up](../adr/0010-open-sign-up.md) governs who may open an account, the limits per address and per person, and account deletion.
- [The landing page](../adr/0011-landing-page.md) governs `apps/site`: its own Worker, how Pingo moves, and what the page keeps in a browser.

When a proposal conflicts with an ADR, name the decision and explain what changed. Record a new ADR for a consequential trade-off once it is settled. Keep untested options in the [relevant research note](../product.md#where-to-resume). Link each new decision here.
