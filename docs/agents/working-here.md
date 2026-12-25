# Working here

What the code does not tell you, and what went wrong before.

## Four ways to do harm

1. **Publishing without the owner's yes.** Merging into `main` publishes to production, where people keep real notes. Get the yes in the conversation that publishes, naming what goes live. A yes relayed by another agent does not count, and the permission check refuses it. Ask before the work starts, so nobody waits at the end. See [Publish Pingo](../publish.md).
2. **Stopping processes by name.** Other agents run the same programs on this computer, and their command lines contain similar paths. Stop only a process whose PID you kept when you started it.
3. **Touching another agent's checkout.** Each one works in its own worktree and branch. The main checkout belongs to the owner.
4. **Reading or showing real data.** Use invented people and notes. This repository is public, so its commits, issues, logs and pictures carry no account IDs, private addresses or personal details.

## In a new worktree

- Run `pnpm install --frozen-lockfile` first. It takes seconds.
- Give the development server and the tests their own port: `PINGO_E2E_PORT` for the app, `PINGO_SITE_PORT` for the landing page.
- Two Vite servers from one checkout hang. Start one at a time.

## Migrations

The ones in `apps/worker/migrations` (D1) and `apps/worker/src/migrations.ts` (each person's Durable Object) are numbered and only add. For a while after a deployment the previous Worker still runs on the new tables. When another branch takes your number first, renumber yours as you merge.

## Splitting work between agents

- One ticket, one worktree, one agent. Tickets that change the same files go one after the other.
- Leave what the next agent would have to rediscover in the ticket or the pull request, and a decision in an [ADR](../adr/). Recordings and drafts stay out of the repository.
