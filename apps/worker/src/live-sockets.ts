import type { LiveEvent } from "@pingo/domain";
import { LiveFrame } from "@pingo/domain";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import { HttpServerResponse } from "effect/http";
import type { NoteAccess } from "./access.ts";
import { Access } from "./access.ts";

const encodeFrame = Schema.encodeSync(LiveFrame);
const sessionChanged = encodeFrame({ _tag: "SessionChanged" });

/**
 * What a connection remembers. Only who it belongs to, never what they may see,
 * because this copy outlives a change of permission.
 */
const Attachment = Schema.Struct({
  /** When the login that opened it expires. */
  loginExpiresAt: Schema.Number,
  session: Schema.String,
});
export type Connection = typeof Attachment.Type;
const decodeAttachment = Schema.decodeUnknownSync(Attachment);
export const connectionOf = (socket: WebSocket) =>
  decodeAttachment(socket.deserializeAttachment());

/** Where the **Session** behind a connection stands has changed. */
const SESSION_CHANGED = 4401;

const closeEach = (
  state: DurableObjectState,
  isOver: (connection: Connection) => boolean
) => {
  for (const socket of state.getWebSockets()) {
    if (socket.readyState === WebSocket.OPEN && isOver(connectionOf(socket))) {
      socket.send(sessionChanged);
      socket.close(SESSION_CHANGED, "Ask again");
    }
  }
};

/**
 * The live connections of one Durable Object, built on the WebSocket
 * Hibernation API because Effect has no helper for it. The runtime owns the
 * sockets, so nothing here is kept in memory and an evicted object still
 * reaches every open browser.
 */
export class LiveSockets extends Context.Service<
  LiveSockets,
  {
    /**
     * Opens a connection that receives `first` before any broadcast. Without
     * it, the connection only waits to be closed.
     */
    readonly accept: (
      connection: Connection,
      first?: LiveEvent
    ) => Effect.Effect<HttpServerResponse.HttpServerResponse>;
    /**
     * Sends an event to every open connection whose **Session** may see it,
     * once pending writes commit.
     */
    readonly broadcast: (
      event: LiveEvent,
      maySee: (access: NoteAccess) => boolean
    ) => Effect.Effect<void>;
    /**
     * Ends every connection of these **Sessions**, hibernating ones included.
     * Each browser then asks where it stands.
     */
    readonly close: (sessions: readonly string[]) => Effect.Effect<void>;
    /** Ends the connections whose login expired. */
    readonly closeExpired: Effect.Effect<void>;
    /** The **Sessions** with an open connection. */
    readonly connected: Effect.Effect<ReadonlySet<string>>;
    /** When the next login behind an open connection expires. */
    readonly nextExpiry: Effect.Effect<number | undefined>;
  }
>()("pingo/LiveSockets") {
  static readonly layer = (state: DurableObjectState) =>
    Layer.effect(
      LiveSockets,
      Effect.map(Access, (access) => {
        const open = Effect.sync(() =>
          state
            .getWebSockets()
            .filter(({ readyState }) => readyState === WebSocket.OPEN)
        );
        return {
          accept: (connection, first) =>
            Effect.sync(() => {
              const { 0: browser, 1: server } = new WebSocketPair();
              state.acceptWebSocket(server);
              server.serializeAttachment(connection);
              if (first) {
                server.send(encodeFrame(first));
              }
              return HttpServerResponse.raw(
                new Response(null, { status: 101, webSocket: browser })
              );
            }),
          broadcast: Effect.fn("LiveSockets.broadcast")(
            function* (event, maySee) {
              const frame = encodeFrame(event);
              const now = yield* Clock.currentTimeMillis;
              for (const socket of yield* open) {
                const { loginExpiresAt, session } = connectionOf(socket);
                const seen = yield* access.of(session).pipe(
                  Effect.map(maySee),
                  Effect.catchTag("Unapproved", () => Effect.succeed(false))
                );
                // The alarm that closes an expired one may be late.
                if (seen && loginExpiresAt > now) {
                  socket.send(frame);
                }
              }
            }
          ),
          close: (sessions) =>
            Effect.sync(() =>
              closeEach(state, ({ session }) => sessions.includes(session))
            ),
          closeExpired: Effect.map(Clock.currentTimeMillis, (now) =>
            closeEach(state, ({ loginExpiresAt }) => loginExpiresAt <= now)
          ),
          connected: Effect.map(
            open,
            (sockets) =>
              new Set(sockets.map((socket) => connectionOf(socket).session))
          ),
          nextExpiry: Effect.map(open, (sockets) =>
            sockets.length === 0
              ? undefined
              : Math.min(
                  ...sockets.map(
                    (socket) => connectionOf(socket).loginExpiresAt
                  )
                )
          ),
        };
      })
    );
}
