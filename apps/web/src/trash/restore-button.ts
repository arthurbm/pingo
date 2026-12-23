import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { NoteSync } from "#notes/note-sync";
import { text } from "#text";
import { Toast, toast } from "#toast";

class Restore extends Command.Service<Restore>()("trash/Restore", {
  args: { id: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ id }) =>
          Effect.sync(() => {
            sync.takeBack(id);
          })
    )
  );
}

const RestoreButtonMessage = UiSchema.TaggedEnum({ Clicked: {} });

const looks = {
  main: "press flex min-h-10 items-center justify-center gap-2 rounded-xl bg-solid px-4 font-semibold text-on max-md:min-h-12.5 max-md:flex-1",
  plain:
    "flex min-h-11 flex-none items-center gap-2 rounded-xl bg-control px-4 font-semibold text-[0.9375rem] text-fg",
};

/** Takes a **Note** out of **Trash**, into the **Inbox**. */
export const RestoreButton = Html.component({
  message: RestoreButtonMessage,
  model: Schema.Null,
  name: "RestoreButton",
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
        $.send(
          Toast,
          toast.Said({ mood: "glad", words: text.backInInbox })
        ).run(Restore.make({ id: $.props.id })),
    },
    view: (h) =>
      h.button
        .attrs({ "aria-label": h.props.label, type: "button" })
        .class(looks[h.props.look])
        .on("click", RestoreButtonMessage.Clicked())
        .children(h.props.look === "main" && Icon(h, "restore"), text.restore),
  })
  .pipe(Component.provide(Restore.layer));
