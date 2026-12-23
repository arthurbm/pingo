import { Effect, Schema, Stream } from "effect";
import { Command } from "effect/ui";
import { NoteStore } from "#notes/note-store";
import { NoteSync } from "#notes/note-sync";
import { sendUnsent, unsentIn } from "#notes/send-unsent";

/** What someone should know before signing out. */
export const SignOutCheck = Schema.Struct({
  /** Whether the device holds the unsent text, so it outlives this window. */
  kept: Schema.Boolean,
  unsent: Schema.Number,
});

export type SignOutCheck = typeof SignOutCheck.Type;

/** Sends what is left and finds out what signing out would cost. */
export class CheckSignOut extends Command.Service<CheckSignOut>()(
  "browsers/CheckSignOut",
  { success: SignOutCheck }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const store = yield* NoteStore;
      const sync = yield* NoteSync;

      return Effect.fnUntraced(function* () {
        yield* sendUnsent(sync);
        yield* Effect.promise(store.flush);
        const book = yield* Stream.runHead(sync.changes);
        return book._tag === "Some"
          ? {
              kept: book.value.device === "kept",
              unsent: unsentIn(book.value).length,
            }
          : { kept: false, unsent: 0 };
      });
    })
  );
}
