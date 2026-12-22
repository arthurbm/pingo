import { Effect, Schema } from "effect";
import { Query } from "effect/ui";
import { Whereabouts } from "./whereabouts.ts";

/** Whether a **Note** waits for the person to choose. See `PausedNote`. */
export class NotePaused extends Query.StreamService<NotePaused>()(
  "notes/NotePaused",
  { args: { id: Schema.String }, success: Schema.Boolean }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      Whereabouts,
      (whereabouts) =>
        ({ id }) =>
          whereabouts.pausedChanges(() => id)
    )
  );
}
