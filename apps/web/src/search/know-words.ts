import { Effect } from "effect";
import { Command } from "effect/ui";
import { idle } from "#idle";
import { NoteSync } from "#notes/note-sync";
import { readWords } from "./near.ts";

/** How long it reads before the browser may do something else. */
const SLICE_MILLIS = 12;

/**
 * Reads the words of the current notes while the browser is idle, for
 * `findNear`. What is typed meanwhile goes first.
 */
export class KnowWords extends Command.Service<KnowWords>()(
  "search/KnowWords",
  // The notes changed since. These words are of no use any more.
  { mode: "switch" }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) => () =>
        Effect.gen(function* () {
          const steps = readWords(sync.current().notes);
          let done = false;
          while (!done) {
            yield* idle;
            const until = performance.now() + SLICE_MILLIS;
            do {
              done = steps.next().done === true;
            } while (!done && performance.now() < until);
          }
        })
    )
  );
}
