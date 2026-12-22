import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { text } from "#text";
import { FIRST, Pin } from "./change-pins.ts";

const PinMessage = UiSchema.TaggedEnum({ Clicked: {} });

/** Pins an open **Note**, or takes the pin off. */
export const PinButton = Html.component({
  message: PinMessage,
  model: Schema.Null,
  name: "PinButton",
  props: Schema.Struct({ id: Schema.String, pinned: Schema.Boolean }),
})
  .make({
    init: () => null,
    update: {
      Clicked: ($) => {
        const { id, pinned } = $.props;
        return $.run(Pin.make({ id, place: pinned ? null : FIRST }));
      },
    },
    view: (h) => {
      const { pinned } = h.props;
      return h.button
        .attrs({
          "aria-label": text.pinNote,
          "aria-pressed": pinned ? "true" : "false",
          title: pinned ? text.unpinNote : text.pinNote,
          type: "button",
        })
        .class(
          "press grid min-h-10 min-w-10 place-items-center rounded-xl hover:bg-tint",
          pinned
            ? "text-accent [&_path]:fill-current"
            : "text-soft hover:text-fg"
        )
        .on("click", PinMessage.Clicked())
        .children(Icon(h, "pin"));
    },
  })
  .pipe(Component.provide(Pin.layer));
