import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { askFirst } from "#ask-first";
import { DiscardText } from "#notes/discard-text";
import { AppRoute } from "#routes";
import { text } from "#text";
import { Leave } from "#way-out";

const DiscardButtonMessage = UiSchema.TaggedEnum({
  Cancelled: {},
  Clicked: {},
  Confirmed: {},
  Discarded: { left: Schema.Boolean },
});

/**
 * Gives up text that is nowhere else, once the person is sure. With nothing left
 * to show, it goes back to the grid.
 */
export const DiscardButton = Html.component({
  message: DiscardButtonMessage,
  model: Schema.Struct({ open: Schema.Boolean }),
  name: "DiscardButton",
  props: Schema.Struct({ id: Schema.String }),
})
  .make({
    init: () => ({ open: false }),
    update: {
      Cancelled: ($) => $.set({ open: false }),
      Clicked: ($) => $.set({ open: true }),
      Confirmed: ($) =>
        $.set({ open: false }).run(
          DiscardText.make({ id: $.props.id }).pipe(
            Command.map((left) => DiscardButtonMessage.Discarded({ left }))
          )
        ),
      Discarded: ($, { left }) =>
        left
          ? $.model
          : $.run(
              Leave.make({ to: AppRoute.Home.href() }).pipe(Command.asNoop)
            ),
    },
    view: (h, { open }) =>
      h.div.class("contents").children(
        h.button
          .attr("type", "button")
          .class("min-h-11 rounded-xl px-4 font-semibold text-fg")
          .on("click", DiscardButtonMessage.Clicked())
          .children(text.discard),
        askFirst(h, {
          action: text.discard,
          busy: false,
          cancelled: DiscardButtonMessage.Cancelled(),
          confirmed: DiscardButtonMessage.Confirmed(),
          open,
          problem: null,
          question: { details: text.discardHint, title: text.discardTitle },
        })
      ),
  })
  .pipe(Component.provide([DiscardText.layer, Leave.layer]));
