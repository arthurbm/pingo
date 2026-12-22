import { PinPlace } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { NoteSync } from "#notes/note-sync";

/** Where a **Note** goes when it is pinned: on top, where the person looks. */
export const FIRST: PinPlace = { after: null, before: null };

/** Pins a **Note** or moves its pin. With `null`, takes it off. */
export class Pin extends Command.Service<Pin>()("pins/Pin", {
  args: { id: Schema.String, place: Schema.NullOr(PinPlace) },
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ id, place }) =>
          Effect.sync(() => (place ? sync.pin(id, place) : sync.unpin(id)))
    )
  );
}
