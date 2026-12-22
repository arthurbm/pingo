import { PinPlace } from "@pingo/domain";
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
  Archived: { id: Schema.String, pin: Schema.NullOr(PinPlace) },
  ThrewAway: {
    /** Where the **Note** was. */
    archived: Schema.Boolean,
    collection: Schema.NullOr(Schema.String),
    id: Schema.String,
    /** Its place among the pins, if it had one. */
    pin: Schema.NullOr(PinPlace),
  },
});
export type Undoable = typeof Undoable.Type;

/**
 * Undoes `what`, and returns what to say. Meanwhile its **Collection** may be
 * deleted, which takes the **Note** from a work browser.
 */
export const undone = (sync: NoteSync["Service"], what: Undoable): string => {
  const { id, pin } = what;
  const place =
    what._tag === "Archived" ? sync.takeBack(id) : sync.takeBack(id, what);
  const note = sync.get(id);
  if (!note) {
    const { collections, inbox } = sync.current();
    // Work has no **Trash**, and this is how one that got there looks.
    const inTrash =
      !inbox &&
      what._tag === "ThrewAway" &&
      collections.some((known) => known.id === what.collection);
    return inTrash ? text.restoreElsewhere : text.noLongerHere;
  }
  if (pin) {
    sync.pin(id, pin);
  }
  // Work may see where it was, or that is gone, so it did not go back there.
  if (what._tag === "ThrewAway" && place === null && what.collection !== null) {
    return note.archived ? text.backInArchive : text.backInInbox;
  }
  return text.noteBack;
};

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
          Effect.sync(() => undone(sync, what))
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
