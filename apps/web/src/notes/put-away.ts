import type { PinPlace } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { text } from "#text";
import { toast } from "#toast";
import { Undoable } from "#undo";
import type { NoteBook } from "./note-sync.ts";
import { NoteSync } from "./note-sync.ts";

const Where = Schema.Literals(["archived", "trashed"]);

/** Moves a **Note** to the archive or **Trash** at once. */
export class PutAway extends Command.Service<PutAway>()("notes/PutAway", {
  args: { id: Schema.String, where: Where },
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ id, where }) =>
          Effect.sync(() =>
            where === "archived" ? sync.archive(id) : sync.throwAway(id)
          )
    )
  );
}

/** Where a **Note** is among the pins. `null` if it is not one. */
const pinPlaceOf = (pins: readonly string[], id: string): PinPlace | null => {
  const at = pins.indexOf(id);
  return at < 0
    ? null
    : { after: pins[at - 1] ?? null, before: pins[at + 1] ?? null };
};

/**
 * What the toast says of a **Note** that is put away, with the way back to where
 * it is now. Whoever puts it away may leave the screen with it, so this comes
 * before `PutAway`, and after what moves the cursor off it.
 */
export const putAwayToast = (
  book: NoteBook | undefined,
  id: string,
  where: typeof Where.Type
) => {
  const { archived = false, collection = null } = book?.notes.get(id) ?? {};
  const pin = pinPlaceOf(book?.pins ?? [], id);
  return where === "archived"
    ? toast.Said({
        mood: "glad",
        undo: Undoable.Archived({ id, pin }),
        words: text.noteArchived,
      })
    : toast.Said({
        mood: "serious",
        undo: Undoable.ThrewAway({ archived, collection, id, pin }),
        words: text.movedToTrash,
      });
};
