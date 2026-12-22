import { Pings } from "@pingo/domain";
import { Effect, Stream } from "effect";
import { Query } from "effect/ui";
import { Server } from "#server";

/** The owner's pings, kept current by live events. */
export class LivePings extends Query.StreamService<LivePings>()(
  "pings/LivePings",
  { success: Pings }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      Server,
      (server) => () => Stream.map(server.live, (event) => event.pings)
    )
  );
}
