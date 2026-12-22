import { isBlank } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import type { LocalNote } from "./note-record.ts";
import { NoteSync } from "./note-sync.ts";

/** An editor nothing was ever kept from. Leaving it would change nothing. */
const isUntouched = (note: LocalNote | undefined) =>
  !note || (note.draft && isBlank(note));

/**
 * Closes one **Note** and readies the opening editor for another. The text goes
 * to the device and the server at once.
 */
export class StartNote extends Command.Service<StartNote>()("notes/StartNote", {
  args: {
    /** The **Note** of the opening editor now. */
    captureId: Schema.String,
    /** The **Note** being left, if one was being written. */
    leaving: Schema.NullOr(Schema.String),
  },
  success: Schema.Struct({
    captureId: Schema.String,
    /** The **Note** that was kept, if there was anything to keep. */
    left: Schema.NullOr(Schema.String),
  }),
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ captureId, leaving }) =>
          Effect.sync(() => {
            sync.flush();
            return {
              // A second tap finds an untouched editor and leaves it alone.
              captureId: isUntouched(sync.get(captureId))
                ? captureId
                : crypto.randomUUID(),
              left:
                leaving === null || isUntouched(sync.get(leaving))
                  ? null
                  : leaving,
            };
          })
    )
  );
}
