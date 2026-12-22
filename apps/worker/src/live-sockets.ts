import type { LiveEvent } from "@pingo/domain";
import { LiveFrame } from "@pingo/domain";
import { Context, Effect, Layer, Schema } from "effect";
import { HttpServerResponse } from "effect/http";
import type { NoteAccess } from "./access.ts";
import { Access } from "./access.ts";

const encodeFrame = Schema.encodeSync(LiveFrame);

/**
 * What a connection remembers. Only who it belongs to, never what they may see,
 * because this copy outlives a change of permission.
 */
const Attachment = Schema.Struct({ session: Schema.String });
const decodeAttachment = Schema.decodeUnknownSync(Attachment);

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
      session: string,
      first: LiveEvent
    ) => Effect.Effect<HttpServerResponse.HttpServerResponse>;
    /**
     * Sends an event to every open connection whose **Session** may see it,
     * once pending writes commit.
     */
    readonly broadcast: (
      event: LiveEvent,
      maySee: (access: NoteAccess) => boolean
    ) => Effect.Effect<void>;
  }
>()("pingo/LiveSockets") {
  static readonly layer = (state: DurableObjectState) =>
    Layer.effect(
      LiveSockets,
      Effect.map(Access, (access) => ({
        accept: (session, first) =>
          Effect.sync(() => {
            const { 0: browser, 1: server } = new WebSocketPair();
            state.acceptWebSocket(server);
            server.serializeAttachment({ session });
            server.send(encodeFrame(first));
            return HttpServerResponse.raw(
              new Response(null, { status: 101, webSocket: browser })
            );
          }),
        broadcast: Effect.fn("LiveSockets.broadcast")(
          function* (event, maySee) {
            const frame = encodeFrame(event);
            for (const socket of state.getWebSockets()) {
              const { session } = decodeAttachment(
                socket.deserializeAttachment()
              );
              if (
                maySee(yield* access.of(session)) &&
                socket.readyState === WebSocket.OPEN
              ) {
                socket.send(frame);
              }
            }
          }
        ),
      }))
    );
}
