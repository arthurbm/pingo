import { Effect } from "effect";
import { Query } from "effect/ui";
import { NoteBook, NoteSync } from "./note-sync.ts";

/** Every **Note** this browser knows, kept current. */
export class LiveNotes extends Query.StreamService<LiveNotes>()(
  "notes/LiveNotes",
  { success: NoteBook }
) {
  static readonly layer = this.toLayer(
    Effect.map(NoteSync, (sync) => () => sync.changes)
  );
}
