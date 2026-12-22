import { Schema } from "effect";
import { Pings } from "./api.ts";

/** Where a browser opens its live connection. */
export const LIVE_PATH = "/api/live";

/**
 * What the server pushes. Every connection starts with a `Snapshot` of
 * persisted state, so a reconnect recovers whatever was missed.
 */
export const LiveEvent = Schema.TaggedUnion({
  PingRecorded: { pings: Pings },
  Snapshot: { pings: Pings },
});
export type LiveEvent = typeof LiveEvent.Type;

/** The text frame that carries one event. */
export const LiveFrame = Schema.fromJsonString(LiveEvent);
