import { CollectionColor, CollectionSymbol } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { iconFor } from "#notes/destination";
import { CollectionFailure, NoteSync } from "#notes/note-sync";
import { Server } from "#server";

/** What a person gives a **Collection**. */
export const Look = Schema.Struct({
  color: CollectionColor,
  name: Schema.String,
  symbol: CollectionSymbol,
});
export type Look = typeof Look.Type;

/** Creates a **Collection**, or changes how one looks. */
export class SaveCollection extends Command.Service<SaveCollection>()(
  "collections/Save",
  {
    args: {
      /** `null` for a new one. */
      id: Schema.NullOr(Schema.String),
      look: Look,
    },
    success: Schema.Union([
      Schema.Literals(["Gone", "Saved"]),
      CollectionFailure,
    ]),
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const sync = yield* NoteSync;
      const { api } = yield* Server;
      return ({ id, look }) => {
        const payload = { ...look, icon: iconFor(look.symbol) };
        return id === null
          ? sync.createCollection(payload).pipe(
              Effect.match({
                onFailure: (reason) => reason,
                onSuccess: () => "Saved" as const,
              })
            )
          : api.collections.change({ params: { id }, payload }).pipe(
              Effect.timeout("15 seconds"),
              Effect.match({
                onFailure: (error) => {
                  if (error._tag === "TooManyAttempts") {
                    return error.seconds;
                  }
                  return error._tag === "CollectionGone"
                    ? ("Gone" as const)
                    : ("Failed" as const);
                },
                onSuccess: () => "Saved" as const,
              })
            );
      };
    })
  );
}
