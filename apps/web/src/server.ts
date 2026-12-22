import type { AccessRequest, LiveEvent } from "@pingo/domain";
import {
  LIVE_PATH,
  LiveFrame,
  OWNER_HEADER,
  OWNER_PARAMETER,
  PingoApi,
} from "@pingo/domain";
import {
  Context,
  Effect,
  Layer,
  Schedule,
  Scheduler,
  Schema,
  Stream,
  SubscriptionRef,
} from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Socket } from "effect/socket";
import { ThisBrowser } from "#this-browser";

const decodeFrame = Schema.decodeUnknownEffect(LiveFrame);

/** What concerns the **Notes**, or whether this browser may see any. */
export type NoteEvent = Exclude<
  LiveEvent,
  { readonly _tag: "RequestsChanged" }
>;
const isNoteEvent = (event: LiveEvent): event is NoteEvent =>
  event._tag !== "RequestsChanged";

/** The browser's one way to reach the Worker, over HTTP and live updates. */
export class Server extends Context.Service<
  Server,
  {
    readonly api: HttpApiClient.ForApi<typeof PingoApi>;
    /**
     * Live events about notes. Starts with a `Snapshot`, and again after each reconnect,
     * so whoever folds it recovers what was missed. It never ends or fails.
     * Each run opens a connection. `connecting` runs before each attempt and
     * `lost` after one ends.
     */
    readonly live: (on: {
      readonly connecting: Effect.Effect<void>;
      readonly lost: Effect.Effect<void>;
    }) => Stream.Stream<NoteEvent>;
    /**
     * Browsers waiting for this one to decide, from the same connection as
     * `live`. While it is lost, the last ones heard of remain.
     */
    readonly requests: Stream.Stream<readonly AccessRequest[]>;
  }
>()("pingo/Server") {
  static readonly layer = Layer.effect(
    Server,
    Effect.gen(function* () {
      // Every request says whose text this page holds, so nothing reaches the
      // account of someone who signed in since. See `OWNER_HEADER`.
      const { owner } = yield* ThisBrowser;
      const url = new URL(LIVE_PATH, location.origin.replace("http", "ws"));
      url.searchParams.set(OWNER_PARAMETER, owner);
      const requests = yield* SubscriptionRef.make<readonly AccessRequest[]>(
        []
      );
      const socket = yield* Socket.makeWebSocket(url.href);
      return {
        api: yield* HttpApiClient.make(PingoApi, {
          baseUrl: location.origin,
          transformClient: HttpClient.mapRequest(
            HttpClientRequest.setHeader(OWNER_HEADER, owner)
          ),
        }),
        live: ({ connecting, lost }) =>
          Stream.fromEffectDrain(connecting).pipe(
            Stream.concat(
              // A socket opens and starts listening in several steps. If a slow
              // page took a break between them, it would miss that the
              // connection opened or failed, and wait ten seconds for nothing.
              Socket.toStream(socket).pipe(
                Stream.provideService(Scheduler.PreventSchedulerYield, true)
              )
            ),
            Stream.decodeText,
            Stream.mapEffect((frame) => decodeFrame(frame)),
            Stream.tap((event) =>
              "requests" in event
                ? SubscriptionRef.set(requests, event.requests)
                : Effect.void
            ),
            // The connection is over, even if it takes a while to close.
            Stream.takeUntil(({ _tag }) => _tag === "SessionChanged"),
            Stream.filter(isNoteEvent),
            // A clean close is a lost connection too.
            Stream.concat(Stream.fail("closed" as const)),
            Stream.tapError(() => lost),
            Stream.retry(
              Schedule.min([
                Schedule.exponential("500 millis"),
                Schedule.spaced("30 seconds"),
              ])
            ),
            Stream.orDie
          ),
        requests: SubscriptionRef.changes(requests),
      };
    })
  ).pipe(
    Layer.provide([
      FetchHttpClient.layer,
      Socket.layerWebSocketConstructorGlobal,
    ])
  );
}
