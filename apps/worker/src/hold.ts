import type { Note, NoteText } from "@pingo/domain";
import {
  CollectionId,
  HOLD_MILLIS,
  isBlank,
  NOT_COUNTING,
} from "@pingo/domain";
import { Schema } from "effect";
import type { Receipt } from "./receipts.ts";

/**
 * The time between moving a **Note** to a **Collection** and showing it to a
 * **Restricted Session** for the first time. `access.ts` decides with it who
 * waits. It never leaves the server.
 */
export const Hold = Schema.Struct({
  /**
   * Where the note was when it started, and every place it only passed through
   * since. `null` is the **Inbox**.
   */
  from: Schema.Array(Schema.NullOr(CollectionId)),
  since: Schema.Number,
  /** `NOT_COUNTING` while the note is empty. */
  until: Schema.Number,
});
export type Hold = typeof Hold.Type;

/** A **Note** as the server keeps it. Only `note` may be sent to anyone. */
export interface KeptNote {
  readonly hold: Hold | undefined;
  /** The IDs of its **Labels**. `note` has their names. */
  readonly labels: readonly string[];
  readonly note: Note;
  /** Its last changes. Only read for the note that somebody changes. */
  readonly receipts?: readonly Receipt[];
  /**
   * The oldest revision with this text in this place. The archive and **Labels**
   * change neither, so an edit based on a revision from before them is no
   * conflict.
   */
  readonly settled: number;
}

/** Whether a hold still applies. This comparison is what ends it. */
export const isRunning = (hold: Hold | undefined, now: number): hold is Hold =>
  hold !== undefined && hold.until > now;

/**
 * The hold of a **Note** after a write that leaves it as `written`. It starts
 * counting with the first words, because until then there is nothing to undo.
 */
export const holdAfter = (
  saved: KeptNote | undefined,
  written: NoteText & Pick<Note, "collection">,
  /** What the browser says is left of it. */
  asked: number | undefined,
  now: number
): Hold | undefined => {
  const { collection } = written;
  const before = saved?.note.collection ?? null;
  const running = isRunning(saved?.hold, now) ? saved.hold : undefined;
  const empty = isBlank(written);
  const goesOn = running && empty === (running.until === NOT_COUNTING);
  if (collection === before && (goesOn || !running)) {
    return saved?.hold;
  }
  const left = Math.min(asked ?? HOLD_MILLIS, HOLD_MILLIS);
  if (collection === null || (left <= 0 && !empty)) {
    return;
  }
  return {
    from: [
      ...(running?.from ?? []),
      ...(collection === before ? [] : [before]),
    ],
    since: running?.since ?? now,
    until: empty ? NOT_COUNTING : now + left,
  };
};
