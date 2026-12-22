import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { listOf, text } from "#text";
import { LabelPicker } from "./label-picker.ts";

const ButtonMessage = UiSchema.TaggedEnum({ ClickedOpen: {}, Closed: {} });

/**
 * The **Labels** of the **Note** in an editor, and the way to change them. On a
 * phone it is a square beside the destination, with how many there are.
 */
export const LabelsButton = Html.component({
  message: ButtonMessage,
  model: Schema.Struct({ open: Schema.Boolean }),
  name: "LabelsButton",
  props: Schema.Struct({ id: Schema.String }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => ({ open: false }),
    update: {
      ClickedOpen: () => ({ open: true }),
      Closed: () => ({ open: false }),
    },
    view: (h, { open }) => {
      const { id } = h.props;
      const labels = bookOf(h.queries.book)?.notes.get(id)?.labels ?? [];
      const some = labels.length > 0;
      const names = listOf(labels);
      return h.div.class("min-w-0 flex-none md:shrink").children(
        h.button
          .attrs({
            "aria-haspopup": "dialog",
            "aria-label": some ? text.labelsOf(names) : text.labels,
            title: some ? names : text.labels,
            type: "button",
          })
          .class(
            "flex h-12.5 min-w-12.5 max-w-full items-center justify-center gap-1.5 rounded-xl bg-control px-3 text-fg"
          )
          // Leaves the cursor in the text, which gets it back afterwards.
          .on("pointerdown", () => undefined, { preventDefault: "always" })
          .on("click", ButtonMessage.ClickedOpen())
          .children(
            h.span
              .class(some ? "text-accent" : "text-soft")
              .children(Icon(h, "label")),
            some &&
              h.span
                .class("font-semibold text-sm md:hidden")
                .children(`${labels.length}`),
            h.span
              .class("truncate text-[0.9375rem] max-md:hidden")
              .children(some ? labels.join(", ") : text.labels)
          ),
        LabelPicker(h, {
          onEmit: { Closed: () => ButtonMessage.Closed() },
          props: { id, open },
        })
      );
    },
  })
  .pipe(Component.provide(LiveNotes.layer));
