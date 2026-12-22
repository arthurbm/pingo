import { Schema } from "effect";
import { Arrival } from "./browser.ts";
import { Collection, CollectionId } from "./collections.ts";
import { Note, NoteId } from "./notes.ts";

/** Where a browser opens its live connection. */
export const LIVE_PATH = "/api/live";

/**
 * What the server pushes. Every live connection starts with a `Snapshot` of
 * persisted state, so a reconnect recovers whatever was missed. Each event only
 * carries what the receiving **Session** may see.
 */
export const LiveEvent = Schema.TaggedUnion({
  /** As in `Snapshot`. Only for personal browsers. */
  ArrivalsChanged: { arrivals: Schema.Array(Arrival) },
  /**
   * Every **Collection** this **Session** may know about, as in `Snapshot`. A
   * **Restricted Session** only receives it when what it knows is not the same
   * any more.
   */
  CollectionsChanged: {
    collections: Schema.Array(Collection),
    /**
     * The one that was just deleted. Its **Notes** are in the **Inbox** now, and
     * nothing else says so. Only a personal browser is told: another one hears
     * of each **Note** that it lost.
     */
    removed: Schema.optionalKey(CollectionId),
  },
  /**
   * This **Session** can no longer see a **Note** that it could see before.
   * Nothing says where the note went, or whether it still exists. Only a
   * personal browser is told: `trashed` is the note in **Trash**, and without it
   * the note was erased for good.
   */
  NoteRemoved: { id: NoteId, trashed: Schema.optionalKey(Note) },
  NoteWritten: { note: Note },
  /**
   * Where this **Session** stands has changed, for better or worse. The last
   * event of a connection. The browser then asks `/api/browser`, without
   * waiting for the connection to finish closing.
   */
  SessionChanged: {},
  Snapshot: {
    /** Personal browsers this one was not told of yet, the oldest first. */
    arrivals: Schema.Array(Arrival),
    /** Every **Collection** this **Session** may know about. */
    collections: Schema.Array(Collection),
    notes: Schema.Array(Note),
    /** Always empty. Apps from before ADR 0009 do not connect without it. */
    requests: Schema.optionalKey(Schema.Array(Schema.Unknown)),
    /** What is in **Trash**. A **Restricted Session** is told nothing of it. */
    trash: Schema.optionalKey(Schema.Array(Note)),
  },
});
export type LiveEvent = typeof LiveEvent.Type;

/** The text frame that carries one event. */
export const LiveFrame = Schema.fromJsonString(LiveEvent);
