# Testing

## What to run, and when

CI runs everything for each pull request, so nothing has to run twice on the way there.

| The change | On this computer | Review |
| --- | --- | --- |
| **Small:** a screen, a text, a style, a fix in one place | `pnpm lint`, `pnpm typecheck`, and the one test of what changed. Without one, use the change once in the app | Read your own diff |
| **Risky:** unsent text, sync, who can see what, signing in, migrations | The same, and the tests of the parts it touches | One review by another agent |

- One browser test: `pnpm --filter @pingo/web test:e2e notes.spec.ts -g "caret"`. One file of the Worker: `pnpm --filter @pingo/worker test login.test.ts`.
- **Never the whole browser suite here.** The command asks for `--all`, which is only for a failure that nothing smaller shows.
- Open the pull request as soon as the change works, and do what is left while CI runs.
- **One round of review.** Fix in place what costs a person text, privacy or access. Say the rest in the pull request, or leave it. A finding is no reason for a new design, another agent or a second review, unless the owner asks.
- Do not wait for a quiet computer. If it is too busy for a browser test, let CI answer.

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

CI tries a failed browser test once more. One that then passes is listed as `flaky` and holds nothing up. Fix it with the next change nearby, or delete it if it does not pass the two questions above.

To fix it, find what it waits for. Wait for that, not for a time. The one limit of each suite is in its configuration.
