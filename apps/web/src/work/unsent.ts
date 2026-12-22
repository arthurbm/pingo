import { isBlank } from "@pingo/domain";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";
import { isPending } from "#notes/note-sync";

/** What a work browser says of text that is only in its memory. */

/** A new **Note** with text and none of the **Collections** yet. */
export const isUndecided = (note: LocalNote): boolean =>
  note.draft && note.collection === null && !isBlank(note);

const isUnsent = (note: LocalNote): boolean =>
  note.state._tag !== "Confirmed" && !(note.draft && isBlank(note));

/** Every **Note** the server does not have as it is here. */
export const unsentIn = ({ notes }: NoteBook): readonly LocalNote[] =>
  Array.from(notes.values()).filter(isUnsent);

/** Whether waiting alone will not send it. */
export const isStuck = (book: NoteBook, note: LocalNote): boolean =>
  isUndecided(note) || note.state._tag === "Refused" || isPending(book, note);
