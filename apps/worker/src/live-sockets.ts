import type { LiveEvent } from "@pingo/domain";
import { LiveFrame } from "@pingo/domain";
import { Context, Effect, Layer, Schema } from "effect";
import { HttpServerResponse } from "effect/http";

const encodeFrame = Schema.encodeSync(LiveFrame);

/**
 * The live connections of one Durable Object, built on the WebSocket
 * Hibernation API because Effect has no helper for it. The runtime owns the
 * sockets, so nothing here is kept in memory and an evicted object still
 * reaches every open browser.
 */
export class LiveSockets extends Context.Service<
  LiveSockets,
  {
    /** Opens a connection that receives `first` before any broadcast. */
    readonly accept: (
      first: LiveEvent
    ) => Effect.Effect<HttpServerResponse.HttpServerResponse>;
    /** Sends an event to every open connection once pending writes commit. */
    readonly broadcast: (event: LiveEvent) => Effect.Effect<void>;
  }
>()("pingo/LiveSockets") {
  static readonly layer = (state: DurableObjectState) =>
    Layer.succeed(LiveSockets, {
      accept: (first) =>
        Effect.sync(() => {
          const { 0: browser, 1: server } = new WebSocketPair();
          state.acceptWebSocket(server);
          server.send(encodeFrame(first));
          return HttpServerResponse.raw(
            new Response(null, { status: 101, webSocket: browser })
          );
        }),
      broadcast: (event) =>
        Effect.sync(() => {
          const frame = encodeFrame(event);
          for (const socket of state.getWebSockets()) {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send(frame);
            }
          }
        }),
    });
}
