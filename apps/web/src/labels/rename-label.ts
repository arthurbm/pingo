import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { NoteSync } from "#notes/note-sync";
import { LabelOutcome, outcomeOf } from "./label-outcome.ts";

/** Gives a **Label** another name, on every **Note** that has it. */
export class RenameLabel extends Command.Service<RenameLabel>()(
  "labels/Rename",
  { args: { from: Schema.String, to: Schema.String }, success: LabelOutcome }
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
