import { isBlank } from "@pingo/domain";
import { Effect, Stream } from "effect";
import type { NoteBook, NoteSync } from "./note-sync.ts";

/** How long to wait for the last text to be sent. */
const SEND_MILLIS = 4000;

export const unsentIn = (book: NoteBook) =>
  Array.from(book.notes.values()).filter(
    (note) => note.state._tag !== "Confirmed" && !(note.draft && isBlank(note))
  );

/** Nothing more will be sent by waiting. */
const isSettled = (book: NoteBook) =>
  book.connection === "lost" ||
  book.connection === "signedOut" ||
  unsentIn(book).every(({ state }) => state._tag === "Refused");

/** Sends what this browser still has, as far as it goes now. */
export const sendUnsent = (sync: NoteSync["Service"]) =>
  Effect.gen(function* () {
    sync.flush();
    yield* sync.changes.pipe(
      Stream.filter(isSettled),
      Stream.runHead,
      Effect.timeoutOption(SEND_MILLIS)
    );
  });
