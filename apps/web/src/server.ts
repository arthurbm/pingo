import type { LiveEvent } from "@pingo/domain";
import { LIVE_PATH, LiveFrame, PingoApi } from "@pingo/domain";
import { Context, Effect, Layer, Schedule, Schema, Stream } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Socket } from "effect/socket";
import { Query } from "effect/ui";

const decodeFrame = Schema.decodeUnknownEffect(LiveFrame);

/** The browser's one way to reach the Worker, over HTTP and live updates. */
export class Server extends Context.Service<
  Server,
  {
    readonly api: HttpApiClient.ForApi<typeof PingoApi>;
    /**
     * Live events. Starts with a `Snapshot`, and again after each reconnect,
     * so whoever folds it recovers what was missed. It never ends or fails.
     */
    readonly live: Stream.Stream<LiveEvent>;
  }
>()("pingo/Server") {
  static readonly layer = Layer.effect(
    Server,
    Effect.gen(function* () {
      const socket = yield* Socket.makeWebSocket(
        `${location.origin.replace("http", "ws")}${LIVE_PATH}`
      );
      return {
        api: yield* HttpApiClient.make(PingoApi, { baseUrl: location.origin }),
        live: Socket.toStream(socket).pipe(
          Stream.decodeText,
          Stream.mapEffect((frame) => decodeFrame(frame)),
          // A clean close is a lost connection too.
          Stream.concat(Stream.fail("closed" as const)),
          Stream.tapError(() => Query.reconnecting),
          Stream.retry(
            Schedule.min([
              Schedule.exponential("500 millis"),
              Schedule.spaced("30 seconds"),
            ])
          ),
          Stream.orDie
        ),
      };
    })
  ).pipe(
    Layer.provide([
      FetchHttpClient.layer,
      Socket.layerWebSocketConstructorGlobal,
    ])
  );
}
