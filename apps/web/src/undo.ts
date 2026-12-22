import { Effect, Schema } from "effect";
import { Command, UiSchema } from "effect/ui";
import { NoteSync } from "./notes/note-sync.ts";
import { text } from "./text.ts";
import { whenDrawn } from "./when-drawn.ts";

/**
 * What the toast offers to undo. An action on a **Note** that takes it out of
 * sight adds a variant here and says how to undo it in `Undo`.
 */
export const Undoable = UiSchema.TaggedEnum({
  ThrewAway: {
    /** Where the **Note** was. */
    collection: Schema.NullOr(Schema.String),
    id: Schema.String,
  },
});
export type Undoable = typeof Undoable.Type;

/** Undoes the last action, and answers with what the toast says next. */
export class Undo extends Command.Service<Undo>()("Undo", {
  args: { what: Undoable },
  success: Schema.String,
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ what }) =>
          Effect.sync(() => {
            const place = sync.takeBack(what.id, what.collection);
            if (place === undefined) {
              return text.restoreElsewhere;
            }
            // Work may see where it was, so it did not go back there.
            return place === null && what.collection !== null
              ? text.backInInbox
              : text.noteBack;
          })
    )
  );
}

/** The cursor goes back to the **Note**, unless someone is writing. */
export const FocusNote = Command.make(
  "FocusNote",
  { args: { id: Schema.String }, mode: "switch" },
  ({ id }) => {
    const name = CSS.escape(id);
    return whenDrawn(
      `[data-card="${name}"], [data-item="${name}"] a`,
      (link) => {
        if (!document.activeElement?.matches("input, textarea")) {
          link.focus({ preventScroll: true });
          link.closest("li")?.scrollIntoView({ block: "nearest" });
        }
      }
    );
  }
);
