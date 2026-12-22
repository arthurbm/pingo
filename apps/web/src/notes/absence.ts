import { text } from "#text";
import type { NoteBook } from "./note-sync.ts";

/** Why some **Notes** may not be here yet, or `undefined` if all of them are. */
export const absence = (
  book: NoteBook | undefined,
  signedOut: string
): string | undefined => {
  if (book?.complete) {
    return;
  }
  switch (book?.connection) {
    case "lost":
      return `${text.offline} ${text.offlineList}`;
    case "signedOut":
      return signedOut;
    default:
      return text.connecting;
  }
};
