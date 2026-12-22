import { Schema } from "effect";
import { AccessRequest } from "./browser.ts";
import { Collection } from "./collections.ts";
import { Note, NoteId } from "./notes.ts";

/** Where a browser opens its live connection. */
export const LIVE_PATH = "/api/live";

/**
 * Where a browser waits for a decision about its request. The connection only
 * ever carries `SessionChanged`, when there is something to ask `/api/browser`.
 */
export const WAITING_PATH = "/api/browser/waiting";

/**
 * What the server pushes. Every live connection starts with a `Snapshot` of
 * persisted state, so a reconnect recovers whatever was missed. Each event only
 * carries what the receiving **Session** may see.
 */
export const LiveEvent = Schema.TaggedUnion({
  /**
   * Every **Collection**. Only for trusted browsers: what a **Restricted
   * Session** knows of them comes with its `Snapshot` and stays the same.
   */
  CollectionsChanged: { collections: Schema.Array(Collection) },
  /**
   * This **Session** can no longer see a **Note** that it could see before.
   * Nothing says where the note went, or whether it still exists.
   */
  NoteRemoved: { id: NoteId },
  NoteWritten: { note: Note },
  /** Every request that awaits a decision. Only for trusted browsers. */
  RequestsChanged: { requests: Schema.Array(AccessRequest) },
  /**
   * Where this **Session** stands has changed, for better or worse. The last
   * event of a connection. The browser then asks `/api/browser`, without
   * waiting for the connection to finish closing.
   */
  SessionChanged: {},
  Snapshot: {
    /** Every **Collection** this **Session** may know about. */
    collections: Schema.Array(Collection),
    notes: Schema.Array(Note),
    /** As in `RequestsChanged`. Empty for a browser that cannot decide. */
    requests: Schema.Array(AccessRequest),
  },
});
export type LiveEvent = typeof LiveEvent.Type;

/** The text frame that carries one event. */
export const LiveFrame = Schema.fromJsonString(LiveEvent);
