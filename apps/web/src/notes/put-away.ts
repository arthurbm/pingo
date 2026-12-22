import type { PinPlace } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { Undoable } from "#undo";
import type { NoteBook } from "./note-sync.ts";
import { NoteSync } from "./note-sync.ts";

/** Where a **Note** is among the pins. `null` if it is not one. */
export const pinPlaceOf = (
  { pins }: Pick<NoteBook, "pins">,
  id: string
): PinPlace | null => {
  const at = pins.indexOf(id);
  return at < 0
    ? null
    : { after: pins[at - 1] ?? null, before: pins[at + 1] ?? null };
};

/**
 * Moves a **Note** to the archive or **Trash** at once, and answers with the way
 * back. Emit what moves the cursor off it before this runs.
 */
export class PutAway extends Command.Service<PutAway>()("notes/PutAway", {
  args: {
    id: Schema.String,
    where: Schema.Literals(["archived", "trashed"]),
  },
  success: Undoable,
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ id, where }) =>
          Effect.sync(() => {
            const { archived = false, collection = null } = sync.get(id) ?? {};
            const pin = pinPlaceOf(sync.current(), id);
            if (where === "archived") {
              sync.archive(id);
              return Undoable.Archived({ id, pin });
            }
            sync.throwAway(id);
            return Undoable.ThrewAway({ archived, collection, id, pin });
          })
    )
  );
}

/** Brings a **Note** back from the archive to where it was. */
export class BringBack extends Command.Service<BringBack>()("notes/BringBack", {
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
