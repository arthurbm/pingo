# Coding standards

For whoever reviews a change. `pnpm lint` already checks what a machine can, so spend the review on what follows. A finding names the rule, the line and what goes wrong because of it.

- **Effect.** Follow the guide that comes with the package, `apps/web/node_modules/effect/AGENTS.md`. Look for data from outside that reaches the code without a Schema, a function that only wraps `Effect.gen` where `Effect.fn` belongs, and the system clock next to an Effect.
- **Access.** Every answer with somebody's data passes the same check of who asks. A new route or socket message that skips it, or repeats it by hand, is a bug even if today it answers correctly.
- **One home for each number.** Limits live in `apps/web/limits.ts`. A copy in a message, a test or the server goes false when the limit changes.
- **Words.** Names follow the [glossary](GLOSSARY.md). Two names for one thing, or one name for two, is a finding. A change in meaning updates the glossary in the same pull request.
- **Decisions.** A change against an [ADR](docs/adr/) rewrites the ADR, and says what changed.
- **Tests.** Judge new ones by [the two questions](docs/agents/testing.md#proof-is-not-always-a-permanent-test). Asking for a test means naming the mistake it would catch.
- **Again.** A finding from an earlier review that comes back is worth a lint rule in [`lint/`](lint/). Propose it.
