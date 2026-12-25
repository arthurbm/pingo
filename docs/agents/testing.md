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

## Review the movement of the landing page

`pnpm --filter @pingo/site watch-motion` scrolls the built page on a phone and on a computer. It prints where Pingo covers text, how long he is away and how busy the page keeps a slow phone, and leaves numbered pictures in `apps/site/motion-report`.

1. Look at every sheet. Search for text he covers, stretches where nothing happens, two things that ask for attention at once, and jumps between two pictures.
2. Fix, and run it again with the same options. Compare the numbers with the first run on the same computer, since a busy one makes them worse.
3. Then use the page by hand: scroll back, stop halfway, turn the phone, send an idea.

## A test that fails without a reason

Find what it waits for. Wait for that, not for a time. A longer limit or a second try on one test hides the cause. The one limit of each suite is in its configuration.
