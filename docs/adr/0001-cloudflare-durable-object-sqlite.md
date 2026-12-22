# Cloudflare Workers and SQLite-backed Durable Objects

We chose Cloudflare Workers with the `cf` CLI. One Durable Object per owner stores their **Notes**, **Collections** and **Labels** in embedded SQLite (`@effect/sql-sqlite-do`) and coordinates updates across their devices. This keeps writes and live updates together without a separate database hop.

## Considered Options

- D1 would add another service for data already scoped to one person. Independent personal inboxes can each use their own [Durable Object](https://developers.cloudflare.com/durable-objects/best-practices/architecture-guidance/). Account management is a separate decision.
- Railway and Vercel were alternatives. Exploring Cloudflare's managed WebSockets and persistence together is an explicit project goal.

## Consequences

[Output gates](https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/) hold outgoing messages until pending writes succeed. A device can still miss an update. On reconnect, clients must refresh from persisted state.

After a deployment, a Worker of one version can reach an object of the other. In 15 changes of version on 2026-12-22 this was over within 45 seconds, except once, when the objects were still the old ones after 64. Cloudflare documents [up to 5 minutes](https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/) for an active object. With [traffic split between two versions](https://developers.cloudflare.com/workers/versions-and-deployments/gradual-deployments/with-durable-objects/) it would not end, so never split it after raising the number below. Each leaves some checks to the other, so neither accepts the other's version: the page gets a 503, keeps its text and tries again. `apps/worker/src/object-contract.ts` holds the number to raise when they start to rely on something new from each other.
