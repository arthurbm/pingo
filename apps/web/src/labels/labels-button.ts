import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { listOf, text } from "#text";
import { LabelPicker } from "./label-picker.ts";

const ButtonMessage = UiSchema.TaggedEnum({ ClickedOpen: {}, Closed: {} });

/**
 * Large text on a small phone leaves the dock no room for a third button, and
 * **+** always stays on screen. There this is `below` the text, which scrolls.
 */
const places = {
  below: "hidden flex-none pb-3 @max-[18rem]:block",
  dock: "min-w-0 flex-none @max-[18rem]:hidden md:shrink",
  icon: "flex-none",
};
const looks = {
  below: "flex h-12.5 items-center gap-1.5 rounded-xl bg-control px-3 text-fg",
  dock: "flex h-12.5 min-w-12.5 max-w-full items-center justify-center gap-1.5 rounded-xl bg-control px-3 text-fg",
  icon: "press grid min-h-10 min-w-10 place-items-center rounded-xl hover:bg-tint",
};

/**
 * The **Labels** of an open **Note**, and the way to change them. Under an
 * editor, a phone has a square beside the destination with how many there are.
 */
export const LabelsButton = Html.component({
  message: ButtonMessage,
  model: Schema.Struct({
    open: Schema.Boolean,
    /** Whether it was ever open. Until then there is no sheet to draw. */
    used: Schema.Boolean,
  }),
  name: "LabelsButton",
  props: Schema.Struct({
    id: Schema.String,
    look: Schema.Literals(["below", "dock", "icon"]),
  }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => ({ open: false, used: false }),
    update: {
      ClickedOpen: () => ({ open: true, used: true }),
      Closed: ($) => $.evolve({ open: false }),
    },
    view: (h, { open, used }) => {
      const { id, look } = h.props;
      const labels = bookOf(h.queries.book)?.notes.get(id)?.labels ?? [];
      const some = labels.length > 0;
      const names = listOf(labels);
      return h.div.class(places[look]).children(
        h.button
          .attrs({
            "aria-haspopup": "dialog",
            "aria-label": some ? text.labelsOf(names) : text.labels,
            title: some ? names : text.labels,
            type: "button",
          })
          .class(looks[look])
          // Leaves the cursor in the text, which gets it back afterwards.
          .on("pointerdown", () => undefined, { preventDefault: "always" })
          .on("click", ButtonMessage.ClickedOpen())
          .children(
            h.span
              .class(some ? "text-accent" : "text-soft")
              .children(Icon(h, "label")),
            look !== "icon" &&
              some &&
              h.span
                .class("font-semibold text-sm md:hidden")
                .children(`${labels.length}`),
            look === "dock" &&
              h.span
                .class("max-w-60 truncate text-[0.9375rem] max-md:hidden")
                .children(some ? labels.join(", ") : text.labels)
          ),
        used &&
          LabelPicker(h, {
            onEmit: {
              Closed: () => ButtonMessage.Closed(),
              Left: () => undefined,
            },
            props: { id, open },
          })
      );
    },
  })
  .pipe(Component.provide(LiveNotes.layer));
