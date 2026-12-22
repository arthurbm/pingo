import type { LiveEvent, Note } from "@pingo/domain";
import { Effect } from "effect";
import type { NoteAccess } from "./access.ts";
import { Collections } from "./collections.ts";
import type { KeptNote } from "./hold.ts";
import { LiveSockets } from "./live-sockets.ts";
import type { Change, LabelChange, PinnedNotes } from "./notes.ts";
import { Notes, pinsSeen } from "./notes.ts";

/** How a **Session** hears of a **Note** that it may see, as it is now. */
export const seenNow = (note: Note): LiveEvent =>
  note.archived
    ? { _tag: "NoteRemoved", archived: note, id: note.id }
    : { _tag: "NoteWritten", note };

/** What every event with news of **Labels** or pins carries along. */
const withCollections = Effect.gen(function* () {
  const { seenBy } = yield* Collections;
  const collections = yield* Effect.orDie(seenBy);
  return (reader: NoteAccess) =>
    ({
      _tag: "CollectionsChanged",
      collections: collections(reader),
    }) as const;
});

/**
 * Tells who sees a **Note** with this **Label** what became of it, and every
 * personal browser which ones there are.
 */
export const announceLabels = Effect.fnUntraced(function* ({
  all,
  on,
  ...news
}: LabelChange) {
  const live = yield* LiveSockets;
  const event = yield* withCollections;
  yield* live.broadcast((reader) => {
    if (reader.personal) {
      return { ...event(reader), labels: { all, ...news } };
    }
    return on.some(reader.mayRead)
      ? { ...event(reader), labels: news }
      : undefined;
  });
});

/**
 * Tells who sees another order of pins than before. A **Restricted Session**
 * hears nothing of a change among the ones it does not see.
 */
export const announcePins = Effect.fnUntraced(function* (
  before: PinnedNotes,
  after: PinnedNotes
) {
  const live = yield* LiveSockets;
  const event = yield* withCollections;
  yield* live.broadcast((reader) => {
    const pins = pinsSeen(reader, after);
    const same = reader.personal
      ? before.revision === after.revision
      : pins.notes.join() === pinsSeen(reader, before).notes.join();
    return same ? undefined : { ...event(reader), pins };
  });
});

/**
 * Shows a **Note** whose hold ended to who waited for it, with its place among
 * the pins.
 */
export const announceRevealed = Effect.fnUntraced(function* (kept: KeptNote) {
  const live = yield* LiveSockets;
  const { pinned } = yield* Notes;
  yield* live.broadcast((reader) =>
    reader.waitedFor(kept) ? seenNow(kept.note) : undefined
  );
  const pins = yield* Effect.orDie(pinned);
  if (pins.notes.some(({ note }) => note.id === kept.note.id)) {
    const event = yield* withCollections;
    yield* live.broadcast((reader) =>
      reader.waitedFor(kept)
        ? { ...event(reader), pins: pinsSeen(reader, pins) }
        : undefined
    );
  }
});

/** Tells each open browser what a change means for what it may see. */
export const announceChange = Effect.fnUntraced(function* (
  { after, before }: Change,
  /** The pins from before it. */
  pins: PinnedNotes
) {
  const live = yield* LiveSockets;
  const { id } = after.note;
  yield* live.broadcast((reader) => {
    if (reader.mayRead(after)) {
      return seenNow(after.note);
    }
    if (reader.personal) {
      return { _tag: "NoteRemoved", id, trashed: after.note };
    }
    return before && reader.mayRead(before)
      ? { _tag: "NoteRemoved", id }
      : undefined;
  });
  if (pins.notes.some(({ note }) => note.id === id)) {
    const notes = yield* Notes;
    yield* announcePins(pins, yield* Effect.orDie(notes.pinned));
  }
});
