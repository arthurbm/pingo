import type { Note } from "@pingo/domain";
import { CollectionId, HOLD_MILLIS } from "@pingo/domain";
import { Schema } from "effect";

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
  until: Schema.Number,
});
export type Hold = typeof Hold.Type;

/** A **Note** as the server keeps it. Only `note` may be sent to anyone. */
export interface KeptNote {
  readonly hold: Hold | undefined;
  readonly note: Note;
}

/** Whether a hold still applies. This comparison is what ends it. */
export const isRunning = (hold: Hold | undefined, now: number): hold is Hold =>
  hold !== undefined && hold.until > now;

/** The hold of a **Note** after a write that leaves it in `collection`. */
export const holdAfter = (
  saved: KeptNote | undefined,
  collection: string | null,
  /** What the browser says is left of it. */
  asked: number | undefined,
  now: number
): Hold | undefined => {
  const before = saved?.note.collection ?? null;
  if (collection === before) {
    return saved?.hold;
  }
  const left = Math.min(asked ?? HOLD_MILLIS, HOLD_MILLIS);
  if (collection === null || left <= 0) {
    return;
  }
  const interrupted = isRunning(saved?.hold, now) ? saved?.hold : undefined;
  return {
    from: [...(interrupted?.from ?? []), before],
    since: interrupted?.since ?? now,
    until: now + left,
  };
};
