import { isBlank } from "@pingo/domain";
import { Effect, Stream } from "effect";
import type { LocalNote } from "./note-record.ts";
import type { NoteBook, NoteSync } from "./note-sync.ts";

/** How long to wait for the last text to be sent. */
const SEND_MILLIS = 4000;

/** Every **Note** the server does not have as it is here. */
export const unsentIn = (book: NoteBook): readonly LocalNote[] =>
  Array.from(book.notes.values()).filter(
    (note) => note.state._tag !== "Confirmed" && !(note.draft && isBlank(note))
  );

/** Nothing more will be sent by waiting. */
const isSettled = (book: NoteBook) =>
  book.connection === "lost" ||
  book.connection === "signedOut" ||
  unsentIn(book).every(({ state }) => state._tag === "Refused");

/** Sends what this browser still has, as far as it goes now. */
export const sendUnsent = Effect.fnUntraced(function* (
  sync: NoteSync["Service"]
) {
  sync.flush();
  yield* sync.changes.pipe(
    Stream.filter(isSettled),
    Stream.runHead,
    Effect.timeoutOption(SEND_MILLIS)
  );
});
