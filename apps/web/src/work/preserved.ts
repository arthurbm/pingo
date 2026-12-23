import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Tell } from "#notes/both-versions";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { text } from "#text";

const PreservedMessage = UiSchema.TaggedEnum({ ClickedGotIt: {} });

/**
 * Says that text written here did not fit in its **Note** and is safe. This
 * browser knows nothing else about it, so there is nothing to open.
 */
export const Preserved = Html.component({
  message: PreservedMessage,
  model: Schema.Null,
  name: "Preserved",
  props: Schema.Struct({ id: Schema.String }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => null,
    update: { ClickedGotIt: ($) => $.run(Tell.make({ id: $.props.id })) },
    view: (h) =>
      h.div
        .attr("role", "status")
        .class("contents")
        .children(
          bookOf(h.queries.book)?.notes.get(h.props.id)?.preserved === true &&
            h.section
              .class(
                "flex flex-none flex-wrap items-center gap-3 border-line border-t bg-panel px-5.5 py-4 text-[0.9375rem] leading-5.5 transition-opacity duration-swap ease-out starting:opacity-0 md:px-14"
              )
              .children(
                h.p
                  .class("min-w-60 max-w-120 flex-1 text-pretty")
                  .children(
                    h.b
                      .class("block font-semibold text-fg")
                      .children(text.preserved),
                    text.preservedHint
                  ),
                h.button
                  .attr("type", "button")
                  .class(
                    "min-h-11 rounded-xl bg-control px-4 font-semibold text-fg"
                  )
                  // Leaves the cursor in the text.
                  .on("pointerdown", () => undefined, {
                    preventDefault: "always",
                  })
                  .on("click", PreservedMessage.ClickedGotIt())
                  .children(text.gotIt)
              )
        ),
  })
  .pipe(Component.provide([LiveNotes.layer, Tell.layer]));
