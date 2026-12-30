# Capture and keyboard search

2026-12-21

[ADR 0002](../adr/0002-effect-end-to-end-with-effect-ui.md) leaves the production frontend open. Start the framework evaluation with the [phone-to-desktop workflow](../product.md) in Effect UI. The visual study below precedes that evaluation.

## Mobile visual study

Open [capture.html](../../prototypes/capture.html) directly in a browser. Keep the prototype directory together for the local scripts and styles. Start on a Samsung Galaxy S23 Ultra in portrait. Reloading clears sample **Note** changes. The editor remembers [appearance preferences](#appearance-preferences) when browser storage is available. Visibility messages simulate a personal phone and one approved work browser. Use sample text.

**What carried over.** The owner expects to expand the compact editor above recent notes on almost every capture. Start in full-screen writing mode. A single note can take five minutes of dictation. Keep the title optional, let the body scroll independently and open history on demand. Preserve the separate reading view, explicit edit action and direct copy from either view.

**Dark mode study.** Mel was the clear favorite for its distinctive identity. Café felt comfortable but familiar. Brisa was rejected. Keep the collection filter and background choices. The previous round also ruled out purple accents and the notebook metaphor.

- **Mel** pairs a smiling drop with warm brown surfaces and an illustrated pilot.
- **Café** combines a folded plane and drop in a smaller mark. Compact spacing fits more of a long draft on a graphite background.
- **Brisa** pairs a wave and sun with a deep blue background and generous line spacing.

**Compare Mel and Grafite.** Mel remained the favorite after trying Brasa, Caju, Mata and Cacau. The [current study](../../prototypes/palettes.html) pairs it with Grafite, a neutral charcoal theme with light controls. The desktop selectors can recall the earlier palettes. On a phone, switch between Mel and Grafite in place. Compare “Nota longa” and “Notas” as well as the empty editor. Body text against the editor background measures 13.72:1 for Mel and 13.98:1 for Grafite.

**Compare drop colors.** The [comparison](../../prototypes/palettes.html) opens on Céu. Change the drop color to compare the adjusted save and copy actions across Mel and Grafite. Changes here are temporary. The [editor](../../prototypes/capture.html) has its own [appearance preferences](#appearance-preferences).

In the full editor, tap Pingo to change the palette, pick a drop color or try four empty states including a blank background. The drawing disappears when writing starts. The collection filter of the study opens over the results and keeps the current search. Check whether it is still easy to dismiss and inspect the matches.

**Editor boundary.** Start with plain text and keep the existing verbatim copy check. A rich editor would require decisions about paste conversion, markup and clipboard output. If long notes become hard to scan, first test light formatting in the reading view while leaving the source untouched.

**Try the long example.** Append `?demo=1` to the local URL for an editable 593-word sample, or find “Um mapa sem pressa” in Notas. Use the word count to jump to the end and continue typing. Open history mid-paragraph, then close it and check the reading position. Save to Trabalho and immediately capture a private thought without a title. Check whether the return to the **Inbox** is obvious. The prototype searches titles and copies the body alone. Verify that this matches how people reuse prompts.

**Dark mode checks in Chrome.** Each version kept the draft across visual changes, hid the drawing during writing and preserved the search query when filtering. The clipboard test compared pasted plain text containing whitespace, Markdown and angle brackets with the body passed to the clipboard API. These checks used simulated windows and sample data.

**Observed in the previous desktop Chrome study.** The 593-word draft survived switching designs. Search found a saved title. A 2,100-word paste with whitespace and Markdown reached the clipboard API unchanged at 320 × 360, 360 × 410, 384 × 385 and 384 × 824 CSS pixels. The save action stayed visible with a work destination and one **Label**. The shortest viewport left about 75 pixels for the body with a two-line title. Verify real keyboard space, dictation and caret visibility on the phone. This study uses plain HTML, CSS and JavaScript. It provides no evidence about sync, access enforcement or Effect UI.

## Appearance preferences

**Agreed.** Tap Pingo to preview Mel or Grafite and choose Laranja, Creme, Sol, Goiaba, Menta or Céu. Start with Mel and Laranja. The first switch to Grafite uses Creme. Remember the last [drop color](../../prototypes/pingo-motion.js) for each [theme](../../prototypes/palettes.css) in the current browser. Keep face B, proportions and gestures consistent. The plane, clouds, stars and trail always follow the selected drop color, including in illustration previews. Other palettes remain in the comparison tool.

**Now in the app.** [`themes.css`](../../apps/web/src/appearance/themes.css) holds Grafite and the other five drops, on top of [Mel with Laranja](../../packages/theme/mel.css), which the landing page shares. Nothing else in the app names a color. [A test](../../apps/web/test/themes.test.ts) computes contrast for all twelve combinations and fails on a fixed color elsewhere. The app differs from the study in this:

- The action of Céu is lighter and closer to cyan, because the study's blue was hard to tell from the **Collection** Trabalho.
- Selected text takes the drop color instead of the browser's blue.
- The choice is under “Aparência” in the settings, which the Pingo menu opens, in a sheet that hardly dims the page. Search finds only **Notes**, so it does not lead there.
- The choice is stored under `pingo-appearance`. It outlives a sign-out, so the sign-in screens keep it. A work browser stores nothing and stays in Mel with Laranja.

**Adjusted accents.** Each of the twelve theme and drop combinations has a tuned action color. Apply it automatically to Nova nota and Copy, with a lighter shade for focus and selection. A fixed orange action competed with a blue plane on Mel. Using Goiaba unchanged made Copy look destructive. Keep **Labels** and filter names neutral. Highlight the active filter icon. Preserve **Collection** markers and visibility warnings independently. In the editor, Ctrl/Cmd+K followed by “Aparência” also finds the controls.

**Storage.** The [editor prototype](../../prototypes/capture.html) saves the theme, per-theme drop colors and illustration under `pingo.appearance.v1`. It ignores the former accent switch and omits it on the next write. If browser storage is blocked, the choices last until reload.

**Prototype checks.** Desktop Chrome confirmed all twelve action colors, neutral labels, stable work visibility text and color, and retention of a draft and reading position during color changes. The theme, drop and background selection indicators now agree. Test on a phone with the keyboard open before shipping.

**Feasibility check.** A temporary browser test used Effect 4.2.1, the [prototype CSS](../../prototypes/palettes.css) and the [actual mascot renderer](../../prototypes/pingo-motion.js). Changing a root data attribute switched the editor colors. A [mount](https://github.com/Effect-TS/effect/blob/effect@4.2.1/packages/effect/src/ui/Mount.ts#L1-L38) updated the existing canvas when its arguments changed. Desktop Chrome retained the same textarea, selection, scroll position and 450-line draft through repeated switches. After reload, both theme choices returned from localStorage. The test stored only appearance settings.

**Implementation references.** The experimental [Effect UI kit](https://effect.website/blog/releases/effect/42) includes a [theme selector example](https://effect.website/docs/v4/api/effect/ui/kit/Select). The app owns the palettes, selection policy and persistence. The same separation works with [shadcn/ui theme variables](https://ui.shadcn.com/docs/theming) and its [Vite switcher](https://ui.shadcn.com/docs/dark-mode/vite). [Grok Bot](https://learn.grok.com/courses/getting-started-with-grok-bot-in-5-steps) offers bot color as an optional accent.

## Mascot study

Keep one face across devices. Scale the whole drop to suit the space. An initial phone trial found the original 42 px header mark legible. The [capture study](../../prototypes/capture.html) now tries 48 px, or 40 px when the keyboard leaves little height. The reaction panel beside or below the editor exercises the selected face B. Keep the panel out of the product.

**Selected face.** Use B in the editor. Its taller, wider eyes and small smile keep the drop cheerful at rest and legible on the phone. To revisit the alternatives, open the [three-face archive](../../prototypes/faces.html) and compare the same ten gestures at 48 px and enlarged. A retains the original wide smile. C uses the library’s own eye shapes without a mouth, cheeks or eye highlights.

**Now in the app.** [`packages/mascot`](../../packages/mascot/README.md) has every gesture below, and `pnpm motion` plays them. It differs from the study in this: the nap ends still after three breaths, network faces act once or twice and hold, every prop takes its color from the drop, and only one Pingo moves at a time.

**Try the reactions.** The [custom poses](../../prototypes/pingo-states.js) and [renderer](../../prototypes/pingo-motion.js) share the same clock. The following behaviors are proposals.

- **Empty editor.** Pingo blinks, glances around and leans in after ten seconds. A custom pose closes the eyes after 22 seconds without interaction. Tap the plane for one flight. Typing cancels it immediately. Avoid drawing attention to other notes during capture.
- **Writing or dictation.** Follow the pencil tip with the eyes. Run a single sweep in the header and settle while the draft remains open. The larger reviewer preview repeats the full stroke. Text input triggers this behavior. The app never listens to the microphone or infers speech activity.
- **Local feedback.** The study nods when a note enters the in-memory list. The app nods only when the server confirms it. Wink after the clipboard write succeeds. In the app, distinguish a local save from a server acknowledgement. Always include a text status.
- **Simulated network feedback.** In the study, Pingo tracks a paper plane during a slow send and waits under a crossed-out cloud while offline. On failure an exclamation mark appears beside the drop so the face remains visible. Pair a failure with recovery controls. Reserve `done` for an occasional milestone such as the first verified cross-device delivery. A server acknowledgement alone cannot establish that another client received a note. Skip `thinking` because capture does not involve AI processing.

**Face revision.** [Compare the three expressions](../../prototypes/expressions.html) and tap each drop to interrupt its animation. The first smile was a hole cut through the body. When the eyes turned, the hole distorted independently. The [canvas renderer](../../prototypes/pingo-motion.js) now draws the cheeks, mouth and eyelids in the projected eye plane. Check the face from both sides, especially during the writing sweep. In the nap, check the change from yawning to breathing and interrupt it by typing.

The [avatar definition](../../prototypes/pingo.json) describes the body and eye placement. The renderer embeds a copy for offline use. The [MIT-licensed bundle](../../prototypes/vendor/open-bot-avatar-0.5.2.js) exposes `avatarFrame`, `createAnimator`, `pointerGaze` and `moodProgress` from [open-bot-avatar 0.5.2](https://www.npmjs.com/package/open-bot-avatar/v/0.5.2) on `window.PingoRuntime`. The smile and props live in the app renderer. Importing the JSON alone will omit them. The [custom pose API](https://github.com/DominikScholz/open-bot-avatar#custom-states) is experimental. Recheck it on upgrades. Mount and destroy the renderer with its host when evaluating Effect UI.

Try a long dictation on the phone, then copy a note. Check that motion stays out of the way, that turning it off keeps feedback legible and that the plane never steals a tap meant for the editor. Compare battery use on a real device before adopting continuous idle motion.

## Visual direction

The [agreed direction](../product.md#agreed-first-release) draws on Todoist's quick capture and Linear's visual restraint. Keep is familiar for fast notes and grids. Material styling is optional. Copper and Memos are research references with limited firsthand use. T3 Code is primarily a destination for copied text.

Keep the agreed visual treatment while testing capture. The following ideas come from product documentation and screenshots. Validate them on a phone before treating them as design decisions.

- [Things](https://culturedcode.com/frozen/2025/09/things-os26-screenshot-macos-io75.jpg) repeats the Today star in navigation and the heading. Try a small dot beside the **Collection** name in the destination picker, heading and search results. Distinguish **Labels** with a tag icon.
- [Drafts](https://docs.getdrafts.com/gettingstarted/) starts in the editor. Try a [short row above the keyboard](https://docs.getdrafts.com/images/docs/gettingstarted/main@2x.png) for destination, visibility and save. Keep the current destination legible while dictating.
- [1Password Quick Access](https://support.1password.com/img/windows/quick-access-windows.png) shows actions in context. Show the selected result's excerpt, destination and primary action together. Try “Enter · Copiar texto” and “Enter · Copy text”.

Follow [WCAG guidance on color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html). Use explicit visibility text before sending to a **Collection** available in a **Restricted Session**. In the prototype, test “Visível também no PC do trabalho” and “Also visible on Work PC” with a named work browser. Check narrow widths, both themes and multiple approved sessions. Verify that people notice the return to the **Inbox** before the next capture.

## Browser options

- **Effect UI.** [Effect 4.2](https://effect.website/blog/effect-ui) includes an experimental component model, queries, DOM rendering and headless controls. Pair `Dialog` with [`Combobox` in inline mode](https://github.com/Effect-TS/effect/blob/effect@4.2.1/packages/effect/src/ui/kit/Combobox.ts#L61-L72) for arrow navigation while focus stays in the search field. [`filter: "none"`](https://github.com/Effect-TS/effect/blob/effect@4.2.1/packages/effect/src/ui/kit/Combobox.ts#L160-L164) preserves the server's results.
- **Vercel UI SDK.** The [beta SDK](https://github.com/vercel-labs/ui) offers a [Command web component](https://ui-sdk.dev/docs/web-components/components/command) with nested actions, shortcuts and fuzzy search. If those features become useful, test `@ui-sdk/web` with [`Html.customElement`](https://ui.effect.website/). Verify that `querychange` updates the search and only `action` activates a result. The integration is unverified.
- **React and shadcn/ui.** [Command](https://ui.shadcn.com/docs/components/base/command) uses [cmdk](https://github.com/dip/cmdk), a React component. This is a fallback if the Effect prototype struggles with keyboard or focus handling. The [CSS theme variables](https://ui.shadcn.com/docs/theming) work independently of React.

## What to test

Use Effect UI Kit and Tailwind with simulated data for the first framework test. Use the keyboard test below to decide whether to repeat the same interaction in React with shadcn/ui. A requirement to recreate accessible navigation by hand, or a reproducible focus failure with the kit, would justify that comparison. Compare desktop reuse separately.

Use the [two dark themes and adjusted accents](#appearance-preferences) with subtle card borders. Keep frequent keyboard actions immediate. In the editor, test Ctrl/Cmd+Enter to start another note and Enter for a newline. A shortcut must leave the draft intact when the palette closes.

1. **Phone capture.** [Copper](https://shadcn.com/copper) demonstrates quick prompt capture and reuse. Open directly into text entry, dictate with the system keyboard and save to the **Inbox** or explicitly choose a **Collection**. Check that literal Markdown survives and that a pending personal capture survives an offline restart and syncs once.
2. **Desktop retrieval.** [Raycast](https://manual.raycast.com/quickstart) exposes actions for the selected result. Offer a visible search button and Ctrl/Cmd+K. Use arrows to select, Enter to copy the original body and Ctrl/Cmd+Enter to open the selected **Note** for reading. Check focus restoration on Escape and offer selectable text if [clipboard access fails](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText).
3. **Restricted Session.** Inspect network responses during search, live updates and reconnects. [ADR 0003](../adr/0003-restricted-sessions.md) requires the server to scope results and suggestions to approved **Collections**. Move a **Note** out of scope while highlighted and verify it disappears before the next action.

### Search feasibility

**Agreed behavior.** Search the title, body and **Labels** without regard to case or accents. Use the **Collection** as an explicit filter. Return only authorized results, including archived matches. The [HTML study](../../prototypes/capture.html) currently also matches the destination name. It opens search but lacks full result navigation, keyboard copy and archive support.

**Effect UI check, 2026-12-21.** The [4.2.1 kit](https://github.com/Effect-TS/effect/blob/effect@4.2.1/packages/effect/src/ui/kit/index.ts) provides building blocks for a command palette. Use [Dialog](https://effect.website/docs/v4/api/effect/ui/kit/Dialog) to manage the overlay and [Combobox](https://effect.website/docs/v4/api/effect/ui/kit/Combobox) in inline mode for arrow navigation. Pingo owns the shortcuts, copy and read actions. For server results set `filter: "none"` so a body match survives even when the displayed title does not match. Enforce [session scope](../adr/0003-restricted-sessions.md) before returning results or suggestions.

**Matching experiment.** In a local Node test with Effect 4.2.1, `makeComboboxFilter("pt-BR").contains` matched `acoes` in `AÇÕES` and `grama` in `programação`. It also matched `#123` in `123` and `C#` in `C++`. The [matcher ignores punctuation](https://github.com/Effect-TS/effect/blob/effect@4.2.1/packages/effect/src/ui/kit/internal/filter.ts#L8-L13). Require partial matches without losing meaningful punctuation. Preserve the original body for copying.

**Storage candidate.** [Durable Objects SQLite](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#sql-api) supports FTS5. The [unicode61 tokenizer](https://www.sqlite.org/fts5.html#unicode61_tokenizer) handles Latin accents, but ordinary token and prefix matching can miss mid-word fragments and discard punctuation. Compare against simple normalized substring search with realistic notes. The [trigram tokenizer](https://www.sqlite.org/fts5.html#the_trigram_tokenizer) has limitations on very short queries. No search backend has been selected or tested in the Worker.

**Typo tolerance experiment, 2026-12-21.** A local Node test used 12 eligible sample notes and excluded a private one before matching. [Fuse.js](https://www.fusejs.io/fuzzy-search.html) 7.5.0 with location and diacritics ignored and a 0.34 threshold ranked short approximate matches above a literal match deep in a long body. [MiniSearch](https://lucaong.github.io/minisearch/) 7.2.0 with prefix matching and fuzzy distance 2 missed `grama` in `programação`. These outcomes apply to the tested configurations.

**Earlier uFuzzy trial.** First match normalized substrings within each permitted title, body and label. Preserve symbols and keep original text for display and copy. Then try [uFuzzy](https://github.com/leeoniya/uFuzzy#how-it-works) 1.0.19 with `intraMode: 1` for a single word of 5–32 letters. Deduplicate by note ID and rank literal matches first. The combined test passed 11 checks including `esocla` before `escola`, a substring after 2,000 words, and distinct `C#` and `C++` queries. The test used a separate whole-reference rule for `#123`, `123` and `#1234`. Raw uFuzzy alone conflated them. First-letter mistakes and multiword typos remain gaps. Verify latency and memory in the Worker on a realistic collection before adopting a library. Never ship the owner's full index to a restricted browser.

**Fuse.js follow-up.** Show literal matches first, then relevant approximate matches in a separate group. Preserve symbols, deduplicate by note ID and filter by permission before either pass. Compare [Fuse.js](https://www.fusejs.io/fuzzy-search.html) 7.5.0 with a hand-written matcher that allows one edit or adjacent transposition in a whole word. A local Node 24 test ran 24 checks per variant on 12 eligible synthetic notes. Both variants used literal substrings first and guarded numeric and symbolic inputs separately. They found the literal result after 2,000 words, preserved `C#` and `C++` and handled a first-letter typo. With `ignoreLocation`, `ignoreFieldNorm`, `ignoreDiacritics` and threshold 0.34, Fuse gave `escola` and `escala` the same score for `esocla`. The custom matcher suggested only `escola`. A lower threshold lost both.

**Superseded on 2026-12-21.** Fuse over full bodies was too slow in a [local Worker test](pre-spec-review.md#findings-that-change-the-plan). Use literal search followed by one-edit matching against distinct words from authorized notes.

**Earlier recommendation.** Use Fuse for suggestions. Keep literal priority and reference handling in Pingo. Neither variant needs to compute approximate matches on technical identifiers. A single-word gate excluded a phrase that Fuse alone matched. Test phrases, short words and long dictations before choosing thresholds. The checks document behavior, including false positives. They do not establish search quality, production latency or authorization.

**Measured in the app, 2026-12-22.** Search runs [in the page](../adr/0008-search-in-the-page.md). One owner had 5,000 synthetic **Notes** with a median of 291 characters, a mean of 703 and a maximum of 5,310, written through the API. The built app ran in headless Chromium against the local development Worker, on a four-core laptop shared with other work. Each range goes from a quiet to a busy moment, as medians.

| What | Time |
| --- | --- |
| Open the search | 126–228 ms |
| First letter, which reads every **Note** once | 132–222 ms |
| Each later letter | 25–41 ms |
| Each arrow key | 17–29 ms |
| Save request, with nobody searching | 65–124 ms |
| Save request, while someone searches | 74–174 ms |

- **Saving.** Search sends the server nothing, so the difference between the last two rows is the laptop's, not the Durable Object's. Three saves of each kind are too few to say more.
- **A slower processor.** With Chromium slowed four times on a busy laptop, opening and the first letter each took about 0.9 s, and later letters 0.2 s. No real phone was measured.
- **`Notes.list`.** 48 ms for 5,000 **Notes** in `workerd`, and 14 ms to encode them. The clock there stands still while code runs, so both come from repeating the step 20 times within one connection and timing it from outside. The object does nothing else for those 60 ms, once per connection.
- **The snapshot.** 4.5 MB of JSON in one frame. It arrived 0.5–0.9 s after the page asked, and the list was on screen 0.7–1.2 s later. Over a real network its size decides: uncompressed, it takes 3.6 s at 10 Mbit/s, on every connection and reconnection. This is fine for the pilot and the first thing to change if someone gets near 5,000 **Notes**. Whether Cloudflare compresses it was not checked.
- **Rows out of sight.** Opening any dialog restyled all 45,000 elements of the list there was then, twice, and took 0.7 s. The [grid](#the-grid) that replaced it only has the cards near the screen.

**Misspellings, 2026-12-22.** The same laptop, now with 5,000 synthetic **Notes** of 18,000 distinct words, before and after suggestions. From an input to the frame that shows it, as medians, in headless Chromium 161 on the built app.

| What | Before | With suggestions | Before, slowed 4× | With suggestions, slowed 4× |
| --- | --- | --- | --- | --- |
| Open the search | 77 ms | 59–102 ms | 437 ms | 222–245 ms |
| First letter | 134–211 ms | 121–161 ms | 820 ms | 542–658 ms |
| Each later letter | 15–28 ms | 16–18 ms | 110 ms | 63–82 ms |
| A misspelled word | finds nothing | 17–24 ms | finds nothing | 60–79 ms |
| Each arrow key | 15–18 ms | 14–16 ms | 34 ms | 42–46 ms |

The laptop was busier in some runs than in others, so read these as “no slower”, not as a gain. The words of all **Notes** are ready about 1 s after the search opens, or 2.5–3.6 s slowed four times. A letter typed meanwhile waits at most 12 ms for them.

What is offered: words of three letters or more, whole, with one wrong, missing or extra letter or one swapped pair. Three letters are near too much, so they are only offered when nothing matches exactly. A query of several words needs all of them, each as written or nearly. A word with a digit or a sign in it, such as `C#` or `ABC-123`, only means itself.

### Long notes

**Decided 2026-12-22.** The body is drawn as text in blocks of a few thousand characters, and the browser leaves out those that are out of sight (`content-visibility`). They end where a line ends. A single paragraph of more than 12,000 characters breaks between two sentences, so one line there ends early. Links and code are told apart just before they come into sight. Every character stays where it was, code marks included, and copying a selection takes the text itself, not what the browser makes of the page.

**Measured, 2026-12-22.** The longest task in ms, with **Notes** of 490 KB and the processor slowed four times, in the installed Chrome 159 on the built app. “Before” is the version without blocks, on the computer. The ranges cover a computer and a phone-sized window.

| What | One line | 17,000 lines | 5,400 links | 1,900 bits of code |
| --- | --- | --- | --- | --- |
| Open to read, before | 730 | 840 | 821 | 874 |
| Open to read | under 135 | under 80 | 61–82 | 114–163 |
| Scroll, and jump to the end | none | none | none | none |
| From the editor back to reading, before | 578 | 698 | 889 | 1,031 |
| From the editor back to reading | 59–68 | 131–141 | 72–74 | 150 |
| Open the editor | 734–809 | 1,727–2,102 | 697–1,003 | 1,550–1,916 |
| Type at the start | 273–368 | 89–100 | 67–73 | 82–93 |
| Type at the end | 115–161 | 181–187 | 51–56 | 176–177 |
| Save | 108–122 | 116–134 | 53–57 | 91–127 |

Showing the grid or the phone's list with all four of them takes 230 to 470 ms, about the same as before.

- **The editor is the browser's own text area**, which lays out all of its text at once. It takes about 0.2 to 0.5 s without the slowdown, once, each time the editor of such a **Note** opens. A text area alone in an empty page takes 0.3 s with 17,000 lines. It is what a phone keyboard and dictation work best with, so it stays.
- **Typing.** Pingo's own work for each key fell from about 80 ms to 25–45 ms, slowed four times, because the framework no longer reads the whole text to tell whether it changed. The rest is the text area.
- **Chromium 161**, which came with the test tool, takes 5.8 s to lay out a text area with 17,000 lines, without any slowdown and in an empty page too. It is in its style step and grows with the square of the lines. The stable version that day was 159, which does not do it. Look again when 161 is out.
- **Selecting all** of such a **Note** by hand draws all of it, which takes 0.5 to 1 s slowed. The Copy button does not.

Firefox was tried by hand once: reading, the jump, continuing at the end and copying all were right. No Safari and no real phone.

### The grid

**Decided 2026-12-22.** The computer opens on a grid of **Notes** instead of a list beside one open **Note**. Two layouts were built with the same 40 texts in Portuguese and compared at 800, 1440 and 1920 px.

- **Lanes**, where each card goes to the shortest column, leave no gaps inside. But the eye cannot tell which card comes next, every card has the same width and the columns end at different heights.
- **Blocks**, the one chosen, fill the full width a few **Notes** at a time: a row of cards of equal height, or a tall card beside two rows. Longer texts get more columns. Of all the ways to cut the next **Notes** into blocks, the one that hides the least text and leaves the least empty paper wins. The order on screen, in the document and for the keyboard is the same, newest first.

Cards are placed by position and size alone, so a later animation can use `transform`. Notes are arranged in pages of 24 to 72, cut by their IDs from the oldest one. A new **Note** therefore moves only the cards of its own page. The first pages are arranged at once and the rest while the browser is idle. Only the cards near the screen exist in the document, so the browser's own Ctrl/Cmd+F does not find the others. Pingo's search does.

**Measured in the app, 2026-12-22.** One owner had 5,000 synthetic **Notes**. The built app ran in headless Chromium with the local development Worker, on a laptop shared with other work.

| What | 1440 × 900 | 1440 × 900, processor slowed 4× | 1920 × 1080, slowed 4× |
| --- | --- | --- | --- |
| First cards after navigation | 0.7 s | 2.0 s | 1.8–2.8 s |
| Frame while scrolling 60 px each, median | 17 ms | 17 ms | 18–28 ms |
| The same, p95 | 19 ms | 29 ms | 36–70 ms |
| Frame while scrolling 1,200 px each, median | 22 ms | 101 ms | 114–148 ms |
| Arrow key | 19–32 ms | 25–79 ms | 23–116 ms |
| End and Home | 15–30 ms | 54–69 ms | 73–79 ms |
| Open a **Note** | 78 ms | 182 ms | 236–295 ms |

The last column goes from a quiet to a busier moment of the laptop. Without slowing, everything stays near one frame. Slowed four times on the wide window, ordinary scrolling can drop to about 36 frames per second, and dragging the scroll bar across thousands of **Notes** visibly lags. A **Note** that arrives causes no long task. No other computer, no Safari or Firefox and no screen reader was tried.

**Filter, 2026-12-22.** The grid starts with a row of places: the **Inbox** and each **Collection**, the favorites first. Choosing one leaves only that one in the row, beside “Mostrar tudo”. Three rows were compared. One that always shows every place keeps the names of everything else in sight, and on a phone the chosen one can scroll out of view. A single button that opens a list hides what there is and takes two taps every time. With more than seven places, the last button opens a list of all.

**Actions of a card, 2026-12-22.** With editing, pins, **Labels**, the archive and **Trash**, a card has five actions besides Copy. Three ways to show them were compared on the same cards.

- **All as icons.** One click for each, but on a narrow card they cover the date and reach its middle, where people press to open it. Six icons in a row are also hard to tell apart.
- **All in a menu.** The calmest, but putting a **Note** away takes two clicks, and that is what people do most after copying.
- **The archive and a menu**, the one chosen. Copy always shows. A mouse or the keyboard on a card also shows the archive and “Mais ações”, which has the rest in words. A pinned card has the grip in place of the archive. A finger always sees the menu and the grip. So a card never has more than three buttons.

**Pinned Notes, 2026-12-22.** They come first, in rows of equal cards with a heading of their own. In the blocks of the rest, a card would change its size and its neighbours at every move, and somebody who puts texts in order by hand looks for them by place. The grip moves one by mouse, finger or keyboard, and pressing the grip of another one drops it there.

With the same 5,000 **Notes**, 1,000 of them labelled and ten pinned, the grid was measured beside the version before it. Frames while scrolling, the arrow keys, End and Home and opening a **Note** took about as long, also with the processor slowed four times.

**Motion on the grid, 2026-12-22.** The page changes first and at once. Only pictures travel after that, by `transform` and `opacity`, so nothing waits for them and a second change goes on from the place on screen. `apps/web/src/moves/plan-moves.ts` has the rules of what moves.

- A card that leaves used to rearrange its whole page of 24 to 72 cards, and half of the screen crossed the other half. Now only the blocks around it are chosen again. The rest goes up or down, and an undo puts every card back where it was.
- If this browser may not show a **Note** any more, nothing moves at all, not even the cards that stay. A card that was put away fades as a picture only while the browser still has the **Note**, and a picture on its way goes at once when that ends.
- Pingo looks once the cards are in place, one time for many in a row. Drawing him while they moved made the browser work out every card again in each frame.

Archiving ten cards in a row, 300 ms apart, with 5,000 synthetic **Notes** and the processor slowed four times, in headless Chromium, against the version without motion. Two runs each on a laptop with other work. The notes and their order were right each time and nothing was left over.

| | 1440 × 900 before | 1440 × 900 now | 1920 × 1080 before | 1920 × 1080 now |
| --- | --- | --- | --- | --- |
| From the click to the next cards on screen, median | 163–170 ms | 176–235 ms | 257–276 ms | 295–356 ms |
| The same, slowest | 204–227 ms | 228–394 ms | 400–410 ms | 405–425 ms |
| Between frames while cards move, median | no motion | 17 ms | no motion | 17 ms |
| The same, p95 | no motion | 32 ms | no motion | 87–89 ms |

Without slowing, the median from the click is 58 ms at 1440 (40 before) and 115 ms at 1920 (58 before).

**On the phone, 2026-12-27.** The phone opened in an empty editor, with a list one tap away. In real use its owner mostly opens it to look at a **Note** and copy it, and does not mind one more tap to write. So the phone now has the same grid, and the list is gone. Three arrangements were compared with the same notes: blocks, as on the computer, lanes as in Google Keep, and one section for each **Collection**. Lanes make it hard to tell what comes next, and sections can leave the newest note far below.

- **Four narrow columns.** Two short notes share a row, and a longer one takes all of it. A short one alone in a row costs more there, or the grid would be a list again. A phone narrower than 19 rem, or with large text, has one card in each row.
- **The color of the Collection** tints the card, in both themes and at work, with its icon and name below the text. All words on it keep a contrast of 4.5 to 1. **Labels** stay neutral.
- **A narrow card has Copy only**, and the name of its **Collection** in place of the time. A finger that stays on it opens the menu, which the open **Note** has as well. An iPhone says nothing of such a press, so there it is only in the **Note**.
- **Back instead of +.** Under text that is already saved, **+** looked like a button to send it. An arrow at the top closes the editor instead, and **+** floats over the grid. Writing two notes in a row takes two taps.
- **Closing goes back in the history** instead of adding to it. So Back leaves the app from the grid, and never opens again what was just closed.
- **A card and its note are one box, 2026-12-29.** It grows and shrinks with text in it all the time: the text of one fades into the other's, both as wide as the box. Before, an empty surface moved and the note was gone at once on the way back. With the processor slowed four times and a note of 120 lines, a frame took 17 ms in the median both ways. What comes from no card, such as a new note or a screen of the menu, rises 16 pixels. From the keyboard, and with less motion, everything still opens at once.
- **Under what is open** the grid is hidden on a phone once the card has grown over it, so that nothing reads or reaches what nobody sees.

**Opening, 2026-12-27.** The built app in headless Chromium with the processor slowed four times, 200 invented **Notes**, the installed version. “Now” is the median of five openings against the local server. “Before” is the version with the list, the median of seven, through a proxy that stood for the network, so the two columns are close but not the same trial.

| | First paint | Notes on screen, before | Notes on screen, now |
| --- | --- | --- | --- |
| Good connection | 0.72 s before, 0.17 s now | 1.15 s | 1.02 s |
| Server one second slower | the same | 2.31 s | 1.01 s |
| No connection | the same | never | 1.00 s |

A [copy of the active notes](../adr/0012-active-notes-on-personal-browsers.md) shows first. The live connection starts before the app does, so its answer arrives sooner. A page without any script draws the bar and a few empty cards. A new version waits four seconds before it downloads. What is left is mostly the script of the app itself. No real phone was measured, and starting the browser comes on top of it.

### Keyboard acceptance checks

Exercise the dialog with [inline Combobox navigation](https://github.com/Effect-TS/effect/blob/effect@4.2.1/packages/effect/src/ui/kit/internal/combobox.ts#L1645-L1652). Verify shortcuts in context before wiring selection to clipboard writes.

- Open over a draft with a selection. Follow the [WAI combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) for arrow navigation. Space in the empty field and Enter during input composition must leave the clipboard untouched.
- After the clipboard write succeeds, close the search overlay, restore the previous focus and selection, briefly confirm the copy and let Pingo wink. Preserve the original note and archive status. On failure keep the text selectable and omit the success signal.
- Keep the highlighted result stable by ID as new matches arrive. Copy only on deliberate activation of an authorized result. A single Escape should restore the prior focus and caret per the [dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).
- Test with a screen reader, a real phone keyboard and the intended work browser. Record failures separately from simulated behavior.

## Capture and draft checks

**One editor.** [Since 2026-12-27](#the-grid) **+** is on the grid, and an arrow closes the editor. What follows is how it began. Nova nota replaces the manual Save action in the [mobile study](../../prototypes/capture.html). A second temporary editor and automatic return to a previous note added a mode the owner did not need. Use Notas to revisit an earlier entry. Show **+** above the keyboard and a tag icon for **Labels**. Give each icon an accessible name and a desktop tooltip. Keep the destination and visibility warning explicit because choosing a collection can expose text to another browser. Preserve the last keystroke even if the user taps before the autosave delay. From a personal browser, reset to the **Inbox** with no title or labels. Never copy the work destination into the next capture.

**References.** [Apple Notes on Mac](https://support.apple.com/pt-br/guide/notes/not9474646a9/mac) and [iCloud.com](https://support.apple.com/pt-br/guide/icloud/mmc0cd6edf/icloud) document saving while writing. [Keep on Android](https://support.google.com/keep/answer/2888246?co=GENIE.Platform%3DAndroid&hl=pt-BR) uses Back to finish. Neither interaction defines a safe publication boundary for a Pingo **Restricted Session**.

**Personal sync.** Once nonblank content exists, preserve it locally on a personal device and automatically synchronize the same private **Note** after a short pause. A local **Draft** stops being a draft when submitted. Repeated pauses must not create duplicates. Never interpret an interruption, a pause in dictation or a device lock as permission to widen visibility.

**Work visibility.** Show which browsers can see Trabalho before selection. Selecting it is the deliberate action that places this note in scope. Continue sending changes while the owner writes. A work browser may copy a partial thought. Keep text private until complete by staying in the **Inbox**. Moving a note back cannot recall copies.

**Resume.** [Since 2026-12-27](#the-grid) a phone goes back to the grid at 15 minutes. On a personal phone, measure time away when the app returns to the foreground. Before 15 minutes restore the same text, caret and destination, with the work warning still visible. At or after 15 minutes preserve the previous capture, then start in the **Inbox**. An idle foreground editor stays open.

**Prototype checks.** On desktop Chrome at simulated widths of 320–728 px, an immediate Nova nota tap preserved the last work edit, reset labels and destination and focused the next body. Ctrl/Cmd+Enter uses the same action in the editor. A double tap added no blank entry. Simulated returns at 14:59 and 15:00 preserved the previous text and chose the expected editor. The study stores notes only in page memory, including a title-only entry. It simulates visibility and times a hidden tab. Reloading loses changes. Real phone keyboard behavior, restart restoration and server enforcement are unverified.

- Before advancing on a personal device, protect pending changes locally. On failure keep the text available to copy or retry. Reconnect offline and verify a single note per capture.
- In a **Restricted Session**, preselect the sole approved **Collection** or require a fresh choice if there are several. Keep unfinished text only in memory. With nonblank text and no destination, prompt for a permitted destination. Disconnect during a write and try **+** and Ctrl/Cmd+Enter. Keep the editor open with copy and retry available. An acknowledgement for an earlier revision must never clear later edits. Confirm the latest write once before opening the next note. Check that the browser stores no durable copy.
- Verify a work browser receives the full final work text, no part of the second private note and no hint of its existence in results, counts or live updates.

## Installed desktop app

The [Electron renderer](https://www.electronjs.org/docs/latest/tutorial/process-model) loads web content. Both Effect UI and React can share a web interface with Electron. Keep clipboard and shortcut integration behind a small [isolated bridge](https://www.electronjs.org/docs/latest/tutorial/security). Keep the work browser usable without installation. If a [system-wide shortcut](https://www.electronjs.org/docs/latest/api/global-shortcut) justifies a personal desktop app, [Electron](https://www.electronjs.org/docs/latest/) could reuse the web UI and bundle Chromium and Node.js. [Rune](https://github.com/anomalyco/rune) draws its own controls on the GPU and would require a separate Rust UI. Prototype the same search and copy flow before comparing startup time, memory and keyboard behavior.

The [OpenCode desktop client](https://github.com/anomalyco/opencode/tree/dev/packages/desktop) prompted interest in Rune for desktop only. [Tauri](https://v2.tauri.app/start/frontend/) is another possible host for a web interface. Evaluate a native mobile client such as React Native with Expo only if an observed PWA limitation warrants it.

## Client state

Try [Effect Query](https://effect.website/docs/v4/api/effect/ui/Query) on its own before adding a second cache. [QueryPersistence](https://effect.website/docs/v4/api/effect/ui/QueryPersistence) excludes optimistic changes. The [pending capture queue](../product.md#agreed-first-release) needs its own durable storage on personal devices. Keep the restricted view in memory. Clear notes at expiry and everything on revocation, as [ADR 0003](../adr/0003-restricted-sessions.md) describes.
