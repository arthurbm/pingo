import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { NoteSync } from "./note-sync.ts";

/** Gives up what the server refused. Answers whether a **Note** is left. */
export class DiscardText extends Command.Service<DiscardText>()(
  "notes/DiscardText",
  { args: { id: Schema.String }, success: Schema.Boolean }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ id }) =>
          Effect.sync(() => {
            sync.discard(id);
            return sync.get(id) !== undefined;
          })
    )
  );
}
