import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { BringBack } from "#notes/put-away";
import { text } from "#text";
import { Toast, toast } from "#toast";

const BringBackMessage = UiSchema.TaggedEnum({ Clicked: {} });

const looks = {
  main: "press flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-xl font-semibold text-soft hover:bg-tint hover:text-fg max-md:min-h-12.5 max-md:min-w-12.5 max-md:bg-control max-md:text-text",
  plain:
    "flex min-h-11 flex-none items-center gap-2 rounded-xl bg-control px-4 font-semibold text-[0.9375rem] text-fg",
};

/** Takes a **Note** out of the archive, to where it was. */
export const BringBackButton = Html.component({
  message: BringBackMessage,
  model: Schema.Null,
  name: "BringBackButton",
  props: Schema.Struct({
    id: Schema.String,
    /** What a screen reader calls it where there are many. */
    label: Schema.optional(Schema.String),
    look: Schema.Literals(["main", "plain"]),
  }),
})
  .make({
    init: () => null,
    update: {
      Clicked: ($) =>
        $.send(Toast, toast.Said({ mood: "glad", words: text.noteBack })).run(
          BringBack.make({ id: $.props.id })
        ),
    },
    view: (h) => {
      const { label = text.unarchive, look } = h.props;
      return h.button
        .attrs({ "aria-label": label, title: text.unarchive, type: "button" })
        .class(looks[look])
        .on("click", BringBackMessage.Clicked())
        .children(
          look === "main" ? Icon(h, "unarchive") : text.unarchiveShort
        );
    },
  })
  .pipe(Component.provide(BringBack.layer));
