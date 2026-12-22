import { Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";
import type { NoteBook } from "./note-sync.ts";
import { isPending, NoteSync } from "./note-sync.ts";

/** Follows which **Notes** had to wait, and counts the ones that got there. */
const followQueue = () => {
  const waiting = new Set<string>();
  let confirmed = 0;
  const leave = (book: NoteBook, id: string) => {
    const state = book.notes.get(id)?.state._tag;
    if (state === "Confirmed") {
      confirmed += 1;
    }
    if (state === undefined || state === "Confirmed" || state === "Refused") {
      waiting.delete(id);
    }
  };
  /** How many the last one to arrive completed. Zero while any waits. */
  return (book: NoteBook) => {
    for (const [id, note] of book.notes) {
      if (!note.draft && isPending(book, note)) {
        waiting.add(id);
      }
    }
    for (const id of waiting) {
      leave(book, id);
    }
    if (waiting.size > 0) {
      return 0;
    }
    const count = confirmed;
    confirmed = 0;
    return count;
  };
};

/**
 * How many **Notes** the server confirmed, each time the last one that had to
 * wait gets there. An ordinary save never waited.
 */
export const delivered = (
  books: Stream.Stream<NoteBook>
): Stream.Stream<number> =>
  Stream.suspend(() =>
    books.pipe(
      Stream.map(followQueue()),
      Stream.filter((count) => count > 0)
    )
  );

const Delivery = Schema.Struct({
  notes: Schema.Number,
  /** Tells one delivery from the next, even of as many **Notes**. */
  turn: Schema.Number,
});

/** Each time everything that had to wait got to the server. */
export class Deliveries extends Query.StreamService<Deliveries>()(
  "notes/Deliveries",
  { success: Delivery }
) {
  static readonly layer = this.toLayer(
    Effect.map(NoteSync, (sync) => () => {
      let turn = 0;
      return delivered(sync.changes).pipe(
        Stream.map((notes) => {
          turn += 1;
          return { notes, turn };
        })
      );
    })
  );
}
