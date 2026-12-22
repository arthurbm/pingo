import { text } from "#text";
import type { NoteBook } from "./note-sync.ts";
import { isPending } from "./note-sync.ts";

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

const where = {
  failed: text.onlyHere,
  kept: text.keptHere,
  unused: text.onlyHere,
};

/** What a list of **Notes** lacks while the server is out of reach, or `undefined`. */
export const missingFrom = (book: NoteBook): string | undefined => {
  const waiting = Array.from(book.notes.values()).some((note) =>
    isPending(book, note)
  );
  const signedOut = book.connection === "signedOut";
  if (
    !(signedOut || book.connection === "lost") ||
    (book.complete && !waiting)
  ) {
    return;
  }
  return [
    // `SignInNotice` already asks for the login.
    !signedOut && text.offline,
    waiting && where[book.device],
    !book.complete && (signedOut ? text.signedOutList : text.offlineList),
  ]
    .filter(Boolean)
    .join(" ");
};
