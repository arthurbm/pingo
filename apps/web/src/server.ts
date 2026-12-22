import type { Arrival, LiveEvent } from "@pingo/domain";
import {
  LIVE_PATH,
  LiveFrame,
  LoginApi,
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
  { readonly _tag: "ArrivalsChanged" }
>;
const isNoteEvent = (event: LiveEvent): event is NoteEvent =>
  event._tag !== "ArrivalsChanged";

/**
 * The one way to reach the Worker for a page that has an owner, over HTTP and
 * live updates. Everything it sends says whose page this is, and the Worker
 * refuses what does not. Never make another client for something that changes or
 * erases: a second person may have signed in since the page opened.
 */
export class Server extends Context.Service<
  Server,
  {
    readonly api: HttpApiClient.ForApi<typeof PingoApi>;
    /**
     * Personal browsers this one was not told of yet, from the same connection
     * as `live`. While it is lost, the last ones heard of remain.
     */
    readonly arrivals: Stream.Stream<readonly Arrival[]>;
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
    readonly login: HttpApiClient.ForApi<typeof LoginApi>["login"];
  }
>()("pingo/Server") {
  static readonly layer = Layer.effect(
    Server,
    Effect.gen(function* () {
      const { owner } = yield* ThisBrowser;
      const options = {
        baseUrl: location.origin,
        // See `OWNER_HEADER`.
        transformClient: HttpClient.mapRequest(
          HttpClientRequest.setHeader(OWNER_HEADER, owner)
        ),
      };
      const { login } = yield* HttpApiClient.make(LoginApi, options);
      const url = new URL(LIVE_PATH, location.origin.replace("http", "ws"));
      url.searchParams.set(OWNER_PARAMETER, owner);
      const arrivals = yield* SubscriptionRef.make<readonly Arrival[]>([]);
      const socket = yield* Socket.makeWebSocket(url.href);
      return {
        api: yield* HttpApiClient.make(PingoApi, options),
        login,
        arrivals: SubscriptionRef.changes(arrivals),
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
              "arrivals" in event
                ? SubscriptionRef.set(arrivals, event.arrivals)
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
      };
    })
  ).pipe(
    Layer.provide([
      FetchHttpClient.layer,
      Socket.layerWebSocketConstructorGlobal,
    ])
  );
}
