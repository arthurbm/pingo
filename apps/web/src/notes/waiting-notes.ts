import { Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";
import { isPending, NoteSync } from "./note-sync.ts";

/** What an editor says about the text of this browser that did not leave yet. */
const Waiting = Schema.Struct({
  /** Whether that text is only in this window. */
  atRisk: Schema.Boolean,
  /** Pending **Notes** other than the one in the editor. */
  others: Schema.Number,
});

export class WaitingNotes extends Query.StreamService<WaitingNotes>()(
  "notes/WaitingNotes",
  { args: { id: Schema.String }, success: Waiting }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ id }) =>
          sync.changes.pipe(
            Stream.map((book) => {
              const pending = Array.from(book.notes.values()).filter(
                (note) => !note.draft && isPending(book, note)
              );
              return {
                atRisk: book.device === "failed" && pending.length > 0,
                others: pending.filter((note) => note.id !== id).length,
              };
            }),
            Stream.changesWith(
              (a, b) => a.atRisk === b.atRisk && a.others === b.others
            )
          )
    )
  );
}
