import { Effect, Queue, Schema, Stream } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { NoteSync } from "./note-sync.ts";

/** What happened to a **Note** that an editor holds. */
export const WritingNews = UiSchema.TaggedEnum({
  /**
   * The ID for the next new **Note** is taken by one that went to **Trash** or
   * was erased for good.
   */
  LostCapture: {
    /** The ID of the next one. */
    fresh: Schema.String,
    id: Schema.String,
  },
  /** The text goes on in a copy. See `Split`. */
  Split: { copy: Schema.String, of: Schema.String },
});

/** Tells the app when an editor has to hold another **Note**. */
export const WatchWriting = Mount.makeStream(
  "WatchWriting",
  {
    args: { captureId: Schema.String },
  },
  (_node, _args, changes) =>
    Stream.unwrap(
      Effect.map(NoteSync, (sync) => {
        const splits = Stream.callback<typeof WritingNews.Type>((queue) =>
          Effect.acquireRelease(
            Effect.sync(() =>
              sync.onSplit((split) =>
                Queue.offerUnsafe(queue, WritingNews.Split(split))
              )
            ),
            (stop) => Effect.sync(stop)
          )
        );
        /** The last ID whose **Note** existed. */
        let known: string | undefined;
        const lost = Stream.zipLatest(changes, sync.changes).pipe(
          Stream.filter(([{ captureId }, { notes, trash }]) => {
            if (notes.has(captureId)) {
              known = captureId;
              return false;
            }
            return trash.has(captureId) || known === captureId;
          }),
          Stream.map(([{ captureId: id }]) =>
            WritingNews.LostCapture({ fresh: crypto.randomUUID(), id })
          )
        );
        return Stream.merge(splits, lost);
      })
    )
);
