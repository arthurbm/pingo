import { isBlank } from "@pingo/domain";
import { Effect, Schema, Stream } from "effect";
import { Command } from "effect/ui";
import { NoteStore } from "#notes/note-store";
import type { NoteBook } from "#notes/note-sync";
import { NoteSync } from "#notes/note-sync";

/** How long leaving waits for the last text to be sent. */
const SEND_MILLIS = 4000;

/** What someone should know before signing out. */
export const SignOutCheck = Schema.Struct({
  /** Whether the device holds the unsent text, so it outlives this window. */
  kept: Schema.Boolean,
  unsent: Schema.Number,
});

export type SignOutCheck = typeof SignOutCheck.Type;

const unsentIn = (book: NoteBook) =>
  Array.from(book.notes.values()).filter(
    (note) => note.state._tag !== "Confirmed" && !(note.draft && isBlank(note))
  );

/** Nothing more will be sent by waiting. */
const isSettled = (book: NoteBook) =>
  book.connection === "lost" ||
  book.connection === "signedOut" ||
  unsentIn(book).every(({ state }) => state._tag === "Refused");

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
        sync.flush();
        yield* sync.changes.pipe(
          Stream.filter(isSettled),
          Stream.runHead,
          Effect.timeoutOption(SEND_MILLIS)
        );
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
