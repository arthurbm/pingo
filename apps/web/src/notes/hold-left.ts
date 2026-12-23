import { isBlank } from "@pingo/domain";
import { Clock, Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";
import type { NoteBook } from "./note-sync.ts";
import { isVisibleAtWork, NoteSync } from "./note-sync.ts";

/**
 * Undoing stops this long before the server shows the **Note**, so that a last
 * tap still gets there in time.
 */
export const LAST_CALL_MILLIS = 500;

/** What the person can still undo about where a **Note** went. */
const HoldLeft = Schema.Struct({
  /** Whether nobody at work could see it before either. */
  first: Schema.Boolean,
  seconds: Schema.Number,
  /** When the server shows it. */
  until: Schema.Number,
});

/** What this window waits for before a **Note** is at work. */
export const holdIn = (book: NoteBook, id: string) => {
  const note = book.notes.get(id);
  if (!note?.held || isBlank(note) || !isVisibleAtWork(book, note.collection)) {
    return { confirmed: false, first: false, until: 0 };
  }
  const { back, seen, until } = note.held;
  return {
    confirmed: note.state._tag === "Confirmed",
    first: !(seen || isVisibleAtWork(book, back)),
    until,
  };
};

/** Counts down until a **Note** shows up at work. `null` with nothing to undo. */
export class NoteHold extends Query.StreamService<NoteHold>()(
  "notes/NoteHold",
  { args: { id: Schema.String }, success: Schema.NullOr(HoldLeft) }
) {
  static readonly layer = this.toLayer(
    Effect.map(NoteSync, (sync) => ({ id }) => {
      const countDown = (until: number, first: boolean) =>
        Stream.unfold(
          0,
          Effect.fnUntraced(function* (pause: number | undefined) {
            if (pause === undefined) {
              return;
            }
            yield* Effect.sleep(pause);
            const left = until - (yield* Clock.currentTimeMillis);
            if (left <= LAST_CALL_MILLIS) {
              return [null, undefined] as const;
            }
            const seconds = Math.ceil(left / 1000);
            const next = Math.max((seconds - 1) * 1000, LAST_CALL_MILLIS);
            return [{ first, seconds, until }, left - next] as const;
          })
        );
      return sync.changes.pipe(
        Stream.map((book) => holdIn(book, id)),
        Stream.changesWith(
          (a, b) => a.until === b.until && a.first === b.first
        ),
        Stream.switchMap(({ first, until }) => countDown(until, first))
      );
    })
  );
}
