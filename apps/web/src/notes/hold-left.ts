import { isBlank } from "@pingo/domain";
import { Clock, Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";
import { isVisibleAtWork, NoteSync } from "./note-sync.ts";

/**
 * Undoing stops this long before the server shows the **Note**, so that a last
 * tap still gets there in time.
 */
const LAST_CALL_MILLIS = 500;

/** What the person can still undo about where a **Note** went. */
const HoldLeft = Schema.Struct({
  /** Whether nobody at work could see it before either. */
  first: Schema.Boolean,
  seconds: Schema.Number,
});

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
            return [{ first, seconds }, left - next] as const;
          })
        );
      return sync.changes.pipe(
        Stream.map((book) => {
          const note = book.notes.get(id);
          return note?.held &&
            isVisibleAtWork(book, note.collection) &&
            !isBlank(note)
            ? {
                first: !(
                  note.held.seen || isVisibleAtWork(book, note.held.back)
                ),
                until: note.held.until,
              }
            : { first: false, until: 0 };
        }),
        Stream.changesWith(
          (a, b) => a.until === b.until && a.first === b.first
        ),
        Stream.switchMap(({ first, until }) => countDown(until, first))
      );
    })
  );
}
