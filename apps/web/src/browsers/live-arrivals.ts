import { Arrival } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Query } from "effect/ui";
import { Server } from "#server";

/** The personal browsers this one was not told of yet, the oldest first. */
export class LiveArrivals extends Query.StreamService<LiveArrivals>()(
  "browsers/LiveArrivals",
  { success: Schema.Array(Arrival) }
) {
  static readonly layer = this.toLayer(
    Effect.map(Server, (server) => () => server.arrivals)
  );
}
