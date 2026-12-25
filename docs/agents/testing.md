# Testing

## What to run, and when

- **While building:** only what you touch. `pnpm --filter @pingo/web test:e2e notes.spec.ts -g "caret"` runs one browser test. `pnpm --filter @pingo/worker test login.test.ts` runs one file.
- **Before the pull request:** `pnpm lint`, `pnpm typecheck` and `pnpm test`.
- **Every browser test:** CI runs them all, in about four minutes. Run them all here only to study a failure that needs it.

Browser tests queue by themselves across worktrees, so call them through `test:e2e`, not `playwright` directly.

## Proof is not always a permanent test

Every change needs proof. Look at it running, reproduce the bug before and after, or measure it. Keep a test only when both are true:

1. It catches a likely mistake that types, lint and the tests we have would miss.
2. That mistake costs a person something: lost or changed text, a **Note** seen by somebody who should not see it, being locked out, or a failure that already came back once.

Then choose the cheapest place that fails without the fix: a rule on its own, the Worker over HTTP, a browser. A browser test needs a reason that the other two cannot cover, such as the service worker, the keyboard or two open windows. Add to a test that already goes there before writing another.

## Navigate instead

For looks, movement, wording and how a new screen feels, open the app and use it once as a person would, on a phone and on a computer. Try long text, an empty screen, less motion and the keyboard. Attach pictures or a short recording to the pull request. No permanent test comes from it, unless you find something that passes the two questions above.

`agent-browser` is good for this. If it says "No usable sandbox", give it the installed Chrome with `AGENT_BROWSER_EXECUTABLE_PATH`.

## A test that fails without a reason

Find what it waits for. Wait for that, not for a time. A longer limit or a second try on one test hides the cause. The one limit of each suite is in its configuration.
