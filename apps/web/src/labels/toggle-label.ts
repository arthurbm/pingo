import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { NoteSync } from "#notes/note-sync";

/** Adds a **Label** to a **Note**, or takes it off. */
export class ToggleLabel extends Command.Service<ToggleLabel>()(
  "labels/Toggle",
  { args: { id: Schema.String, name: Schema.String, on: Schema.Boolean } }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ id, name, on }) =>
          Effect.sync(() =>
            sync.label(id, { add: on ? [name] : [], remove: on ? [] : [name] })
          )
    )
  );
}
