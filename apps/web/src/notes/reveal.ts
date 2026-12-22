import { Clock, Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";
import { holdIn } from "./hold-left.ts";
import type { NoteBook } from "./note-sync.ts";
import { NoteSync } from "./note-sync.ts";

const Reveal = Schema.Struct({
  /** Grows each time the server shows the **Note** at work. */
  turn: Schema.Number,
  /** Whether that is still to come. */
  waiting: Schema.Boolean,
});

/**
 * The moment when a **Note** is really at work: the server confirmed the
 * destination and the time to undo is over. One that was there already, or that
 * the person took back, has no such moment.
 */
export const revealOf = (
  books: Stream.Stream<NoteBook>,
  id: string
): Stream.Stream<typeof Reveal.Type> =>
  Stream.suspend(() => {
    let turn = 0;
    let waiting = false;
    return books.pipe(
      Stream.map((book) => holdIn(book, id)),
      Stream.changesWith(
        (a, b) =>
          a.until === b.until &&
          a.first === b.first &&
          a.confirmed === b.confirmed
      ),
      Stream.switchMap(({ confirmed, first, until }) =>
        Stream.unwrap(
          Effect.map(Clock.currentTimeMillis, (now) => {
            const moment = () => ({ turn, waiting });
            const arrive = Effect.sync(() => {
              turn += waiting ? 1 : 0;
              waiting = false;
              return moment();
            });
            if (!first) {
              waiting = false;
              return Stream.sync(moment);
            }
            if (confirmed && until <= now) {
              return Stream.fromEffect(arrive);
            }
            // Text added later waits for the server, but it is there already.
            waiting ||= until > now;
            return confirmed
              ? Stream.concat(
                  Stream.sync(moment),
                  Stream.fromEffect(
                    Effect.andThen(Effect.sleep(until - now), arrive)
                  )
                )
              : Stream.sync(moment);
          })
        )
      ),
      Stream.changesWith((a, b) => a.turn === b.turn && a.waiting === b.waiting)
    );
  });

/** See `revealOf`. */
export class NoteReveal extends Query.StreamService<NoteReveal>()(
  "notes/NoteReveal",
  { args: { id: Schema.String }, success: Reveal }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ id }) =>
          revealOf(sync.changes, id)
    )
  );
}
