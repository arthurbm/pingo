import { Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";
import type { NoteBook } from "./note-sync.ts";
import { isPending, NoteSync } from "./note-sync.ts";

/** A send that takes longer than this deserves a word about it. */
const SLOW_MILLIS = 2000;

/**
 * What is wrong with sending, as seen from one **Note**. `refused` and `atRisk`
 * need the person. `unreachable` text waits for the server. `slow` only takes
 * long.
 */
const Trouble = Schema.NullOr(
  Schema.Literals(["atRisk", "refused", "slow", "unreachable"])
);
export type Trouble = typeof Trouble.Type;

const troubleIn = (book: NoteBook, id: string): Trouble | "sending" => {
  const notes = Array.from(book.notes.values()).filter(({ draft }) => !draft);
  const waits = notes.some((note) => isPending(book, note));
  if (book.notes.get(id)?.state._tag === "Refused") {
    return "refused";
  }
  if (waits) {
    // `SignInNotice` already asks for the login.
    const isSignedOut = book.connection === "signedOut";
    const other = isSignedOut ? null : ("unreachable" as const);
    return book.device === "failed" ? "atRisk" : other;
  }
  // An editor with text only talks about its own. A new one, about the last.
  const here = notes.filter((note) => note.id === id);
  return (here.length > 0 ? here : notes).some(
    ({ state }) => state._tag === "Sending"
  )
    ? "sending"
    : null;
};

export const troubleOf = (
  books: Stream.Stream<NoteBook>,
  id: string
): Stream.Stream<Trouble> =>
  books.pipe(
    Stream.map((book) => troubleIn(book, id)),
    Stream.changes,
    Stream.switchMap((trouble) =>
      trouble === "sending"
        ? Stream.make(null).pipe(
            Stream.concat(
              Stream.fromEffect(
                Effect.as(Effect.sleep(SLOW_MILLIS), "slow" as const)
              )
            )
          )
        : Stream.make(trouble)
    ),
    Stream.changes
  );

/** See `Trouble`. */
export class NoteTrouble extends Query.StreamService<NoteTrouble>()(
  "notes/NoteTrouble",
  { args: { id: Schema.String }, success: Trouble }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ id }) =>
          troubleOf(sync.changes, id)
    )
  );
}
