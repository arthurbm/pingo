import { isBlank } from "@pingo/domain";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";
import { isPending } from "#notes/note-sync";

/** What a work browser says of text that is only in its memory. */

/** A new **Note** with text and none of the **Collections** yet. */
export const isUndecided = (note: LocalNote): boolean =>
  note.draft && note.collection === null && !isBlank(note);

/** Whether waiting alone will not send it. */
export const isStuck = (book: NoteBook, note: LocalNote): boolean =>
  isUndecided(note) || note.state._tag === "Refused" || isPending(book, note);
