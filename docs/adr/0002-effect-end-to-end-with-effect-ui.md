# Effect contracts and a web prototype with `effect/ui`

We chose Effect for the Worker (`@effect/platform-cloudflare`) and shared contracts (`effect/Schema`) in a pnpm + Turborepo monorepo (`apps/` and `packages/`). We will evaluate the [experimental Effect UI API](https://effect.website/blog/this-week-in-effect/147) in a prototype before committing to the production frontend. The deciding interactions are mobile text capture and keyboard search, selection and copy.

## Considered Options

- React, TanStack and shadcn/ui would give us familiar components and tools. We want to evaluate Effect UI's model, routing, queries and headless components together. Use the [keyboard and phone tests](../research/interface.md#what-to-test) to decide whether to compare the same interaction in React.
- A minimal scaffold lets us choose how the Worker and UI share contracts without adapting a Better-T-Stack template.

## Consequences

- Since [Effect 4.2](https://effect.website/blog/releases/effect/42), the `effect` package provides `effect/ui`, `effect/ui/html` for browsers and `effect/ui/kit` for headless components.
- Before implementation, use the official [effect-ts skill](https://github.com/Effect-TS/skills) and read the installed package's `AGENTS.md` and linked UI guides. Experimental APIs can change even in patch releases.
