import { Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";
import type { NoteBook } from "./note-sync.ts";
import { NoteSync } from "./note-sync.ts";

/**
 * The **Notes** that came from another browser since the list was complete.
 * What is written here starts as a draft or unsent, and is no news.
 */
export const arrivals = (
  books: Stream.Stream<NoteBook>
): Stream.Stream<readonly string[]> =>
  Stream.suspend(() => {
    let known: Set<string> | undefined;
    return books.pipe(
      Stream.map((book) => {
        const before = known;
        if (!(before || book.complete)) {
          return [];
        }
        // What comes back from **Trash** was here all along.
        known = new Set([...book.notes.keys(), ...book.trash.keys()]);
        return Array.from(book.notes.values())
          .filter(
            ({ archived, copyOf, draft, id, state }) =>
              before &&
              !archived &&
              !before.has(id) &&
              // An empty editor of this browser has nothing to send yet.
              !draft &&
              state._tag === "Confirmed" &&
              // This browser wrote it, and says so in its own words.
              copyOf === null
          )
          .map(({ id }) => id);
      }),
      Stream.filter((ids) => ids.length > 0)
    );
  });

/** See `arrivals`. */
export class Arrivals extends Query.StreamService<Arrivals>()(
  "notes/Arrivals",
  { success: Schema.Array(Schema.String) }
) {
  static readonly layer = this.toLayer(
    Effect.map(NoteSync, (sync) => () => arrivals(sync.changes))
  );
}
