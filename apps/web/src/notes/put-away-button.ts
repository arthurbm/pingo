import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { text } from "#text";
import { Toast, toast } from "#toast";
import { PutAway } from "./put-away.ts";

const PutAwayMessage = UiSchema.TaggedEnum({
  Clicked: {},
  PutAway: { undo: PutAway.success },
});
const PutAwayEvents = UiSchema.TaggedEnum({
  /** Sent while the **Note** is still there, to move the cursor off it. */
  Leaves: { id: Schema.String },
});

const looks = {
  card: "grid size-9 place-items-center rounded-lg text-soft hover:bg-tint hover:text-fg",
  main: "press grid min-h-10 min-w-10 place-items-center rounded-xl text-soft hover:bg-tint hover:text-fg",
};

const ways = {
  archived: { icon: "archive", label: text.archiveNote },
  trashed: { icon: "trash", label: text.moveToTrash },
} as const;

/** What the toast says of a **Note** that was put away, with its undo. */
export const putAwayToast = (undo: typeof PutAway.success.Type) =>
  toast.Said({
    mood: undo._tag === "Archived" ? "glad" : "serious",
    undo,
    words: undo._tag === "Archived" ? text.noteArchived : text.movedToTrash,
  });

/**
 * Moves a **Note** to the archive or **Trash** at once. The toast offers the way
 * back.
 */
export const PutAwayButton = Html.component({
  events: PutAwayEvents,
  message: PutAwayMessage,
  model: Schema.Null,
  name: "PutAwayButton",
  props: Schema.Struct({
    id: Schema.String,
    look: Schema.Literals(["card", "main"]),
    where: Schema.Literals(["archived", "trashed"]),
  }),
})
  .make({
    init: () => null,
    update: {
      Clicked: ($) => {
        const { id, where } = $.props;
        return $.emit(PutAwayEvents.Leaves({ id })).run(
          PutAway.make({ id, where }).pipe(
            Command.map((undo) => PutAwayMessage.PutAway({ undo }))
          )
        );
      },
      PutAway: ($, { undo }) => $.send(Toast, putAwayToast(undo)),
    },
    view: (h) => {
      const { icon, label } = ways[h.props.where];
      return h.button
        .attrs({ "aria-label": label, title: label, type: "button" })
        .class(looks[h.props.look])
        .on("click", PutAwayMessage.Clicked())
        .children(Icon(h, icon));
    },
  })
  .pipe(Component.provide(PutAway.layer));
