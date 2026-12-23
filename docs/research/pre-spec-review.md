# Review before the v0 spec

2026-12-21 · Five independent reviews of the documents and the [phone prototype](../../prototypes/capture.html), covering spec readiness, visual design, motion, usage and engineering. No real phone, work computer or deployed Worker was tested.

**Verdict.** Ready for a spec, now published as [issue 1](https://github.com/arthurbm/pingo/issues/1). The privacy model and data ownership hold up. Lifecycle edges and most screens outside phone capture were undesigned.

## Decisions accepted by the owner

On 2026-12-21 the owner accepted the desktop list beside one open **Note**, the pause before continuing a shared note, the five-second Undo, the handling of unsent text when work access ends, blue for Trabalho with collection icons, the replacement for Fuse and delivery in stages. The [product brief](../product.md) and ADRs record them. On 2026-12-22 a [grid](interface.md#grid-on-the-computer) replaced the list on the computer.

**Test seams accepted.** Test the server through its HTTP and WebSocket boundary in `workerd` with two clients. Test the product through one browser run of the [first real test](../product.md#the-first-real-test).

## Findings that change the plan

- **Restrict the sign-in API.** A local Better Auth 1.7.31 experiment with an in-memory store let an email PIN session list the owner's sessions and sign out the personal browser. Expose only the routes needed to sign in, read the current session and sign out. Put everything else behind a trusted Pingo **Session**.
- **Use a plain textarea.** An [open Effect bug](https://github.com/Effect-TS/effect/issues/11840) reverses typed text in a controlled input on one Android phone. Keep the text field outside Effect UI's control.
- **Avoid Fuse over full bodies.** In local `workerd` with 5,000 synthetic notes, literal search took 6–23 ms. Fuse took 0.3–2.9 s and would block saves in the same Durable Object. Use literal search, then one-edit matching against a stored list of distinct words from authorized notes. This replaces the [Fuse recommendation](interface.md#search-feasibility).
- **Define one write protocol.** The client creates the note ID. Each write carries an operation ID and base revision, one at a time per note. Keep deletion markers so late retries cannot restore a note. Autosave left **Draft** without a clear end, so end it at the first autosave.
- **Save locally while typing.** Android can close the app without a final event. Write to IndexedDB during input and again when hidden. Persist the time, caret and note ID for the 15-minute rule.
- **Separate data by environment.** A subdomain is only an address. Give production and development separate Workers, Durable Objects, D1 databases and secrets.

## Prototype defects to avoid carrying over

- Choosing a destination or label moves focus away from the text and interrupts dictation.
- The check mark flashes at every pause, yet **+** after a pause gives no confirmation.
- Opening a note from the list briefly shows the editor behind it. Closing the note loses the list.
- Search keeps the previous query and hides why a long note matched.
- Escape leaves the editor, so later typing and Ctrl+K do nothing.
- A long **Collection** name pushes **+** off a narrow screen.
- The held plane, cloud and pencil trail stay orange when the drop changes color.
- Idle animation draws continuously, even behind the notes list.

## Delivery order

The [v0 spec](https://github.com/arthurbm/pingo/issues/1) holds the current order. The owner reduced the first round to what is needed for real use, skipped a separate phone trial of the editor and moved Docker after v0.

**Screens still to design.** First run and recovery, work access and phone approval, session management, **Collection** and **Label** management, archive, **Trash**, export, and offline or conflict states.
