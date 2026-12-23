import { isBlank } from "@pingo/domain";
import { Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";
import { isUndecided } from "#work/unsent";
import { Refusal } from "./note-record.ts";
import type { NoteBook } from "./note-sync.ts";
import { isPending, NoteSync } from "./note-sync.ts";

/**
 * What the screen says about saving a **Note**. `blank` is an editor with
 * nothing to save. `offline` text waits for a connection and `signedOut` text for
 * its owner. A number is how many seconds a limit on requests makes it wait. A **Note** in
 * **Trash** has nothing to save. `undecided` text is of a work browser and has no
 * **Collection** yet. The others are refusals.
 */
export const SaveStatus = Schema.Union([
  Schema.Number,
  Schema.Literals([
    "blank",
    "saving",
    "saved",
    "retrying",
    "offline",
    "signedOut",
    "trashed",
    "undecided",
    ...Refusal.literals,
  ]),
]);
export type SaveStatus = typeof SaveStatus.Type;

const statusOf = (book: NoteBook, id: string): SaveStatus => {
  if (book.trash.has(id)) {
    return "trashed";
  }
  const note = book.notes.get(id);
  if (!note || (note.draft && isBlank(note))) {
    return "blank";
  }
  if (book.device === "unused" && isUndecided(note)) {
    return "undecided";
  }
  if (isPending(book, note)) {
    if (book.connection === "signedOut") {
      return "signedOut";
    }
    if (book.limited !== null) {
      return book.limited;
    }
    if (book.connection !== "live") {
      return "offline";
    }
  }
  switch (note.state._tag) {
    case "Refused":
      return note.state.reason;
    case "Confirmed":
      return "saved";
    case "Sending":
      return note.state.retrying ? "retrying" : "saving";
    default:
      return "saving";
  }
};

/**
 * The status of one **Note**. "Saved" waits for a real stop, so the words stay
 * still while someone pauses to think between sentences.
 */
export class NoteSaveStatus extends Query.StreamService<NoteSaveStatus>()(
  "notes/NoteSaveStatus",
  { args: { id: Schema.String }, success: SaveStatus }
) {
  static readonly layer = this.toLayer(
    Effect.map(NoteSync, (sync) => ({ id }) => {
      let shown: SaveStatus | undefined;
      return sync.changes.pipe(
        Stream.map((book) => statusOf(book, id)),
        Stream.changes,
        Stream.switchMap((status) =>
          Stream.fromEffect(
            Effect.as(
              Effect.sleep(
                shown === "saving" && status === "saved" ? "1500 millis" : 0
              ),
              status
            )
          )
        ),
        Stream.tap((status) =>
          Effect.sync(() => {
            shown = status;
          })
        ),
        Stream.changes
      );
    })
  );
}
