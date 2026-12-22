import { Schema } from "effect";
import { AccessRequest } from "./browser.ts";
import { Note } from "./notes.ts";

/** Where a browser opens its live connection. */
export const LIVE_PATH = "/api/live";

/**
 * Where a browser waits for a decision about its request. The connection never
 * carries anything. It closes when there is something to ask `/api/browser`.
 */
export const WAITING_PATH = "/api/browser/waiting";

/**
 * What the server pushes. Every connection starts with a `Snapshot` of
 * persisted state, so a reconnect recovers whatever was missed. Each event only
 * carries what the receiving **Session** may see.
 */
export const LiveEvent = Schema.TaggedUnion({
  NoteWritten: { note: Note },
  /** Every request that awaits a decision. Only for trusted browsers. */
  RequestsChanged: { requests: Schema.Array(AccessRequest) },
  Snapshot: {
    notes: Schema.Array(Note),
    /** As in `RequestsChanged`. Empty for a browser that cannot decide. */
    requests: Schema.Array(AccessRequest),
  },
});
export type LiveEvent = typeof LiveEvent.Type;

/** The text frame that carries one event. */
export const LiveFrame = Schema.fromJsonString(LiveEvent);
