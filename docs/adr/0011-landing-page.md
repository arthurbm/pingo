# The landing page is its own app, in Astro, with GSAP for movement

Pingo's page lives in `apps/site` and deploys as its own Worker on `pingonotes.com` and `www`. The app stays on `app.pingonotes.com`. The two share only [`packages/theme`](../../packages/theme/README.md), with colors, font and curves, and [`packages/mascot`](../../packages/mascot/README.md), with Pingo's living face.

The page tells a story, so it must be complete as text before anything moves. [Astro](https://docs.astro.build/en/concepts/why-astro/) builds each language into one HTML file with its styles inside, and sends only the scripts we write. [GSAP](https://gsap.com/docs/v3/) then moves what is already there. A phone without scripts, a reader who asks for less motion and a search engine all get the whole story.

## Considered options

- **A route of the app.** It would load the service worker, the identity bindings and Effect UI for people who only want to read. A mistake in the page could take the app down.
- **Effect UI, as in the app.** It draws in the browser. The page would be empty until its script ran.
- **CSS scroll animations instead of GSAP.** They cannot carry one Pingo between scenes, sizes and moods on every browser we support.
- **The Astro adapter for Cloudflare.** The page has no server rendering. The Worker only chooses a language and redirects, which is one small file with fast tests.

## Consequences

- GSAP is free, commercial use included, but it is **not open source**. [Its license](https://gsap.com/community/standard-license/) forbids using it in visual animation builders that compete with Webflow. Keep its notices. Whoever forks Pingo receives it under those terms, not under Pingo's.
- `/pt/` and `/en/` always show their own language. The root answers in the browser's language, without a redirect. The switch keeps the choice in the browser's local storage, with no cookie, so a small script in the head applies it before the first paint, at the root and on a lost address. The server never learns the choice.
- The page sets no cookies. Its only request to anyone else counts the visit with [Cloudflare Web Analytics](https://www.cloudflare.com/web-analytics/), which uses no cookies and identifies nobody. `src/count-visit.ts` loads it after the page, and only on the main address. The app is never counted, because people's notes are there. A content security policy built with each page allows that one script and nothing else.
- `astro build` makes the pages, and a second build packs them with the Worker for each deployment. `cf build` alone would pack old pages, so use the scripts of `apps/site`.
- The app has its own Worker, so `/privacy` and `/terms` on the main address redirect to the app, where Google's consent screen already points.
- Only this Worker claims the main address. The app gave it up, so releasing the app cannot take it back. A publication takes an address from another Worker only when its name is typed (`packages/publishing/src/addresses.ts`), because `cf` takes it without asking when it has no terminal.
- A push to `main` [publishes the page](../publish.md) when something it uses changed since its last publication that worked, and a push to `dev` does the same on the development address. The root answers with the commit it came from in `x-pingo-commit`, and the check after publishing compares that and both pages with what was built. A change only in the Worker is seen too.
- One Pingo moves over the still page. Each place where he can be is a `data-spot` in the HTML, and `src/motion/places.ts` says from what scroll on he belongs there. So a jump, a resize and a slow scroll end in the same place. `src/motion/itinerary.ts` decides when he goes: only where he can stand for a moment before the reader has left. A new scene needs its spot, a role in `places.ts` and, if its own things move, a file in `src/motion/scenes`.
- Reading comes first. Pingo knows where the text is (`src/motion/ink.ts`), goes around it, and crosses it only small and on his way. His plane may be large only for someone who sent a text and watches it.
- Whatever begins belongs to a life (`src/motion/life.ts`), of the page or of one layout, which ends all of it together. The page scrolls by itself only from `src/guide.ts`: to follow a text that was sent, and to show the button that the keyboard of a phone covers. Any gesture of the visitor ends it.
- What moves is loaded after the text. Without it, with less motion or after a pause, the page is the still one. The pause is remembered in local storage as `pingo-motion`, as the language is as `pingo-language`. Nothing else is kept, and both only after somebody chooses.
- One setting, `PINGO_IS_OPEN` in `apps/site/src/settings.ts`, decides whether the main button opens Pingo or shows its code.
