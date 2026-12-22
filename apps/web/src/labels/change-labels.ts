import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { LabelFailure, NoteSync } from "#notes/note-sync";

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

const Outcome = Schema.Literals(["Done", ...LabelFailure.literals]);
const outcomeOf = Effect.match({
  onFailure: (reason: LabelFailure): typeof Outcome.Type => reason,
  onSuccess: (): typeof Outcome.Type => "Done",
});

/** Gives a **Label** another name, on every **Note** that has it. */
export class RenameLabel extends Command.Service<RenameLabel>()(
  "labels/Rename",
  { args: { from: Schema.String, to: Schema.String }, success: Outcome }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ from, to }) =>
          outcomeOf(sync.renameLabel(from, to))
    )
  );
}

/** Deletes a **Label**. Its **Notes** stay. */
export class RemoveLabel extends Command.Service<RemoveLabel>()(
  "labels/Remove",
  { args: { name: Schema.String }, success: Outcome }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ name }) =>
          outcomeOf(sync.removeLabel(name))
    )
  );
}
