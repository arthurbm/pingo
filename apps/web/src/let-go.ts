import { Effect } from "effect";
import { Command } from "effect/ui";
import { NoteSync } from "./notes/note-sync.ts";
import { Undoable } from "./undo.ts";

/**
 * Nobody can undo it any more. A work browser waits for this, because it cannot
 * take back what already happened.
 */
export class LetGo extends Command.Service<LetGo>()("LetGo", {
  args: { what: Undoable },
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ what }) =>
          Effect.sync(() => sync.letGo(what.id))
    )
  );
}
