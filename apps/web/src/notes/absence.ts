import { text, waitOf } from "#text";
import type { NoteBook } from "./note-sync.ts";
import { isPending } from "./note-sync.ts";

/** What there is to say while a limit lasts, or `undefined` without one. */
const limitIn = ({ limited }: NoteBook) =>
  limited === null ? undefined : text.limited(waitOf(limited));

/** What comes back with the connection. */
const othersOf = ({ copied }: NoteBook) =>
  copied ? text.offlineArchive : text.offlineList;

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
      return limitIn(book) ?? `${text.offline} ${othersOf(book)}`;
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
  const limited = limitIn(book);
  if (
    !(signedOut || limited || book.connection === "lost") ||
    (book.complete && !waiting)
  ) {
    return;
  }
  if (limited && !signedOut) {
    return waiting ? `${limited} ${where[book.device]}` : limited;
  }
  return [
    // `SignInNotice` already asks for the login.
    !signedOut && text.offline,
    waiting && where[book.device],
    !book.complete && (signedOut ? text.signedOutList : othersOf(book)),
  ]
    .filter(Boolean)
    .join(" ");
};
