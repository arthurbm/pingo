import { isBlank } from "@pingo/domain";
import { Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";
import type { LocalNote } from "./note-record.ts";
import { NoteSync } from "./note-sync.ts";

/**
 * What the screen says about saving a **Note**. `blank` is an editor with
 * nothing to save. The last three are refusals.
 */
export const SaveStatus = Schema.Literals([
  "blank",
  "saving",
  "saved",
  "retrying",
  "NotFound",
  "Stale",
  "TooLong",
]);
export type SaveStatus = typeof SaveStatus.Type;

const statusOf = (note: LocalNote | undefined): SaveStatus => {
  if (!note || (note.draft && isBlank(note))) {
    return "blank";
  }
  switch (note.state._tag) {
    case "Refused":
      return note.state.reason;
    case "Confirmed":
      return "saved";
    case "Sending":
      return note.state.retrying ? "retrying" : "saving";
    default:
      return "saving";
  }
};

/**
 * The status of one **Note**. "Saved" waits for a real stop, so the words stay
 * still while someone pauses to think between sentences.
 */
export class NoteSaveStatus extends Query.StreamService<NoteSaveStatus>()(
  "notes/NoteSaveStatus",
  { args: { id: Schema.String }, success: SaveStatus }
) {
  static readonly layer = this.toLayer(
    Effect.map(NoteSync, (sync) => ({ id }) => {
      let shown: SaveStatus | undefined;
      return sync.changes.pipe(
        Stream.map(({ notes }) => statusOf(notes.get(id))),
        Stream.changes,
        Stream.switchMap((status) =>
          Stream.fromEffect(
            Effect.as(
              Effect.sleep(
                shown === "saving" && status === "saved" ? "1500 millis" : 0
              ),
              status
            )
          )
        ),
        Stream.tap((status) =>
          Effect.sync(() => {
            shown = status;
          })
        ),
        Stream.changes
      );
    })
  );
}
