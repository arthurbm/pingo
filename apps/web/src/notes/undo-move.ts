import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { text } from "#text";
import { destinationOf } from "./destination.ts";
import { HoldBar } from "./hold-bar.ts";
import { NoteHold } from "./hold-left.ts";
import { bookOf, LiveNotes } from "./live-notes.ts";
import { NoteSync } from "./note-sync.ts";

const UndoMessage = UiSchema.TaggedEnum({ Clicked: {} });

/** Takes a **Note** back to where it was before it was sent somewhere. */
class Undo extends Command.Service<Undo>()("notes/Undo", {
  args: { id: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ id }) =>
          Effect.sync(() => {
            const held = sync.get(id)?.held;
            if (held) {
              sync.edit(id, { collection: held.back });
              sync.flush(id);
            }
          })
    )
  );
}

/** The seconds before a **Note** shows up at work, with a way out. */
export const UndoMove = Html.component({
  message: UndoMessage,
  model: Schema.Null,
  name: "UndoMove",
  props: Schema.Struct({ id: Schema.String }),
  queries: {
    book: { args: () => ({}), query: LiveNotes },
    hold: { args: ({ props }) => ({ id: props.id }), query: NoteHold },
  },
})
  .make({
    init: () => null,
    update: { Clicked: ($) => $.run(Undo.make({ id: $.props.id })) },
    view: (h) => {
      const hold = AsyncResult.getOrElse(h.queries.hold, () => null);
      const book = bookOf(h.queries.book);
      const { name } = destinationOf(
        book?.collections ?? [],
        book?.notes.get(h.props.id)?.collection ?? null
      );
      return h.div.class("contents").children(
        // Said once. The count is only for the eyes.
        h.span
          .attr("role", "status")
          .class("sr-only")
          .children(hold && (hold.first ? text.showsSoon : text.movedTo(name))),
        hold &&
          h.div
            .class(
              "relative flex min-h-11 w-full items-center justify-between gap-3 pl-1 text-[0.9375rem] text-fg leading-5"
            )
            .children(
              h.span
                .attr("aria-hidden", "true")
                .class("wrap-anywhere tabular-nums")
                .children(
                  hold.first ? text.showsIn(hold.seconds) : text.movedTo(name)
                ),
              h.button
                .attr("type", "button")
                .class(
                  "min-h-11 flex-none rounded-xl px-3.5 font-semibold text-accent"
                )
                // Leaves the cursor in the text.
                .on("pointerdown", () => undefined, {
                  preventDefault: "always",
                })
                .on("click", UndoMessage.Clicked())
                .children(text.undo),
              HoldBar(h, hold.until)
            )
      );
    },
  })
  .pipe(Component.provide([Undo.layer, NoteHold.layer, LiveNotes.layer]));
