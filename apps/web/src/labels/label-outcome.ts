import { Effect, Schema } from "effect";
import { LabelFailure } from "#notes/note-sync";

/** What came of a change of a **Label** itself. */
export const LabelOutcome = Schema.Union([
  Schema.Literal("Done"),
  LabelFailure,
]);

export const outcomeOf = Effect.match({
  onFailure: (reason: LabelFailure): typeof LabelOutcome.Type => reason,
  onSuccess: (): typeof LabelOutcome.Type => "Done",
});
