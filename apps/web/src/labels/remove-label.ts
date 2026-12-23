import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { NoteSync } from "#notes/note-sync";
import { LabelOutcome, outcomeOf } from "./label-outcome.ts";

/** Deletes a **Label**. Its **Notes** stay. */
export class RemoveLabel extends Command.Service<RemoveLabel>()(
  "labels/Remove",
  { args: { name: Schema.String }, success: LabelOutcome }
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
