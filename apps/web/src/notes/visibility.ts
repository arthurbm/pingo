import { isBlank, NOT_COUNTING } from "@pingo/domain";
import { text } from "#text";
import type { LocalNote } from "./note-record.ts";
import type { NoteBook } from "./note-sync.ts";
import { isVisibleAtWork } from "./note-sync.ts";

/**
 * Who sees a **Note** as far as the server confirmed, which is not always what
 * the person chose. `held` can still be undone. `arriving` and `leaving` wait
 * for the server: work will see the first and may still see the second.
 */
export type Visibility =
  "arriving" | "held" | "leaving" | "personal" | "visible";

/** What to say when it is not simply where the **Note** is. */
export const visibilityWords: Record<Visibility, string | undefined> = {
  arriving: text.willShow,
  held: text.stillPersonal,
  leaving: text.leavingWork,
  personal: undefined,
  visible: text.visibleAtWork,
};

export const visibilityOf = (
  book: NoteBook,
  note: LocalNote,
  /** What is left of its hold. See `NoteHold`. */
  hold: { readonly first: boolean } | null
): Visibility => {
  const { collection, held, reach } = note;
  if (reach.some((id) => id !== collection && isVisibleAtWork(book, id))) {
    return "leaving";
  }
  if (!isVisibleAtWork(book, collection)) {
    return "personal";
  }
  if (hold?.first) {
    return "held";
  }
  const empty = held?.until === NOT_COUNTING && isBlank(note);
  return empty || reach.some((id) => id !== collection)
    ? "arriving"
    : "visible";
};
