import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { whyNot } from "#failure";
import { Server } from "#server";

/** Deletes a **Collection**. Its **Notes** stay. */
export class RemoveCollectionNow extends Command.Service<RemoveCollectionNow>()(
  "collections/Remove",
  {
    args: { id: Schema.String },
    /** What went wrong, in words. `null` once it is gone. */
    success: Schema.NullOr(Schema.String),
  }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      Server,
      ({ api }) =>
        ({ id }) =>
          api.collections
            .remove({ params: { id } })
            .pipe(
              Effect.timeout("15 seconds"),
              Effect.match({ onFailure: whyNot, onSuccess: () => null })
            )
    )
  );
}
