import { Effect, Schema, Stream } from "effect";
import { Command, UiSchema } from "effect/ui";
import type { NoteBook } from "#notes/note-sync";
import { NoteSync } from "#notes/note-sync";
import { unsentIn } from "#notes/send-unsent";
import { isStuck } from "./unsent.ts";

/** Longer than an answer usually takes, with a first retry. */
const ANSWER_MILLIS = 10_000;

const Started = UiSchema.TaggedEnum({
  /** This one has to get to the server first. */
  Blocked: { id: Schema.String },
  Started: { id: Schema.String },
});

/** What a new **Note** waits for: `on its way`, or the ID of one that is stuck. */
const holdUp = (book: NoteBook) => {
  const unsent = unsentIn(book);
  const stuck = unsent.find((note) => isStuck(book, note));
  if (stuck) {
    return { id: stuck.id, stuck: true };
  }
  const [next] = unsent;
  return next && { id: next.id, stuck: false };
};

/**
 * Starts a **Note** once the server has all the text of this page, because
 * nothing else keeps it. Whatever holds that up is for the person to see.
 */
export class StartAtWork extends Command.Service<StartAtWork>()(
  "work/StartAtWork",
  { mode: "switch", success: Started }
) {
  static readonly layer = this.toLayer(
    Effect.map(NoteSync, (sync) =>
      Effect.fnUntraced(function* () {
        sync.flush();
        yield* sync.changes.pipe(
          Stream.map(holdUp),
          Stream.filter((by) => by?.stuck !== false),
          Stream.runHead,
          Effect.timeoutOption(ANSWER_MILLIS)
        );
        const held = holdUp(sync.current());
        if (held) {
          return Started.Blocked({ id: held.id });
        }
        const id = crypto.randomUUID();
        sync.start(id);
        return Started.Started({ id });
      })
    )
  );
}
