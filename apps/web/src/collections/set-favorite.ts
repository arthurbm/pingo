import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { Server } from "#server";

/** Puts a **Collection** among the first ones, or back among the others. */
export class SetFavorite extends Command.Service<SetFavorite>()(
  "collections/SetFavorite",
  {
    args: { favorite: Schema.Boolean, id: Schema.String },
    success: Schema.Boolean,
  }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      Server,
      ({ api }) =>
        ({ favorite, id }) =>
          api.collections
            .change({ params: { id }, payload: { favorite } })
            .pipe(
              Effect.timeout("15 seconds"),
              Effect.match({ onFailure: () => false, onSuccess: () => true })
            )
    )
  );
}
