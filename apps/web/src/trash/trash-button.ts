import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { NoteSync } from "#notes/note-sync";
import { text } from "#text";
import { Toast, toast } from "#toast";
import { Undoable } from "#undo";

class ThrowAway extends Command.Service<ThrowAway>()("trash/ThrowAway", {
  args: { id: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ id }) =>
          Effect.sync(() => sync.throwAway(id))
    )
  );
}

const TrashButtonMessage = UiSchema.TaggedEnum({ Clicked: {} });
const TrashButtonEvents = UiSchema.TaggedEnum({
  /** Sent while the **Note** is still there, to move the cursor off it. */
  ThrewAway: { id: Schema.String },
});

const looks = {
  card: "grid size-9 place-items-center rounded-lg text-soft hover:bg-tint hover:text-fg",
  icon: "grid h-7 w-9 place-items-center rounded-lg text-soft hover:bg-tint hover:text-fg max-md:size-11.5",
  main: "press grid min-h-10 min-w-10 place-items-center rounded-xl text-soft hover:bg-tint hover:text-fg max-md:min-h-12.5 max-md:min-w-12.5 max-md:bg-control max-md:text-text",
};

/** Moves a **Note** to **Trash** at once. The toast offers the way back. */
export const TrashButton = Html.component({
  events: TrashButtonEvents,
  message: TrashButtonMessage,
  model: Schema.Null,
  name: "TrashButton",
  props: Schema.Struct({
    /** Where the **Note** is, for the way back. */
    collection: Schema.NullOr(Schema.String),
    id: Schema.String,
    look: Schema.Literals(["card", "icon", "main"]),
  }),
})
  .make({
    init: () => null,
    update: {
      Clicked: ($) => {
        const { collection, id } = $.props;
        return $.emit(TrashButtonEvents.ThrewAway({ id }))
          .send(
            Toast,
            toast.Said({
              mood: "serious",
              undo: Undoable.ThrewAway({ collection, id }),
              words: text.movedToTrash,
            })
          )
          .run(ThrowAway.make({ id }));
      },
    },
    view: (h) =>
      h.button
        .attrs({
          "aria-label": text.moveToTrash,
          title: text.moveToTrash,
          type: "button",
        })
        .class(looks[h.props.look])
        .on("click", TrashButtonMessage.Clicked())
        .children(Icon(h, "trash")),
  })
  .pipe(Component.provide(ThrowAway.layer));
