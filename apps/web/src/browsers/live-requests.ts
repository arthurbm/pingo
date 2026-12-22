import { AccessRequest } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Query } from "effect/ui";
import { Server } from "#server";

/** The browsers that wait for this one to decide, oldest first. */
export class LiveRequests extends Query.StreamService<LiveRequests>()(
  "browsers/LiveRequests",
  { success: Schema.Array(AccessRequest) }
) {
  static readonly layer = this.toLayer(
    Effect.map(Server, (server) => () => server.requests)
  );
}
