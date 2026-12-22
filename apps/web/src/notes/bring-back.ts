import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { NoteSync } from "./note-sync.ts";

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
