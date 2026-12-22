import { Effect } from "effect";
import { AsyncResult } from "effect/reactivity";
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

/** What `LiveNotes` last said, or `undefined` before it said anything. */
export const bookOf = (
  result: AsyncResult.AsyncResult<NoteBook, unknown>
): NoteBook | undefined => AsyncResult.getOrElse(result, () => undefined);
