# Effect contracts and a web app with `effect/ui`

We chose Effect for the Worker (`@effect/platform-cloudflare`) and shared contracts (`effect/Schema`) in a pnpm + Turborepo monorepo (`apps/` and `packages/`). The web app starts on the [experimental Effect UI API](https://effect.website/blog/this-week-in-effect/147) without a separate trial. Its text area stays a native element outside the framework’s control because of an [open input bug](https://github.com/Effect-TS/effect/issues/11840). Mobile text capture and keyboard search, selection and copy decide whether it stays.

## Considered Options

- React, TanStack and shadcn/ui would give us familiar components and tools. We want to evaluate Effect UI's model, routing, queries and headless components together. Use the [keyboard and phone tests](../research/interface.md#what-to-test) to decide whether to move to React.
- A minimal scaffold lets us choose how the Worker and UI share contracts without adapting a Better-T-Stack template.

## Consequences

- Since [Effect 4.2](https://effect.website/blog/releases/effect/42), the `effect` package provides `effect/ui`, `effect/ui/html` for browsers and `effect/ui/kit` for headless components.
- Before implementation, use the official [effect-ts skill](https://github.com/Effect-TS/skills) and read the installed package's `AGENTS.md` and linked UI guides. Experimental APIs can change even in patch releases.
