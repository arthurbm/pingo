import { DurableObject } from "cloudflare:workers";
import { CloudflareTracer } from "@effect/platform-cloudflare";
import { SqliteClient } from "@effect/sql-sqlite-do";
import { LIVE_PATH, PingoApi } from "@pingo/domain";
import { Effect, Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";
import { LiveSockets } from "./live-sockets.ts";
import { migrations } from "./migrations.ts";
import { PingStore } from "./pings.ts";

const PingHandlers = HttpApiBuilder.group(
  PingoApi,
  "pings",
  Effect.fn(function* (handlers) {
    const pings = yield* PingStore;
    const live = yield* LiveSockets;
    return handlers.handleAll({
      read: () => Effect.orDie(pings.read),
      record: () =>
        pings.record.pipe(
          Effect.orDie,
          Effect.tap((recorded) =>
            live.broadcast({ _tag: "PingRecorded", pings: recorded })
          )
        ),
    });
  })
);

const LiveRoute = HttpRouter.add(
  "GET",
  LIVE_PATH,
  Effect.gen(function* () {
    const pings = yield* PingStore;
    const live = yield* LiveSockets;
    return yield* live.accept({
      _tag: "Snapshot",
      pings: yield* Effect.orDie(pings.read),
    });
  })
);

const routes = Layer.mergeAll(
  HttpApiBuilder.layer(PingoApi).pipe(Layer.provide(PingHandlers)),
  LiveRoute
);

/**
 * Everything one owner has, and the only place their data is served from. The
 * Worker has already identified the owner before a request gets here.
 */
export class OwnerObject extends DurableObject {
  readonly #http: { readonly handler: (request: Request) => Promise<Response> };

  constructor(state: DurableObjectState, env: Env) {
    super(state, env);
    const database = SqliteClient.layer({ storage: state.storage });
    const http = HttpRouter.toWebHandler(
      routes.pipe(
        Layer.provideMerge(
          Layer.mergeAll(PingStore.layer, LiveSockets.layer(state))
        ),
        Layer.provide(migrations),
        Layer.provide(database),
        Layer.provide(HttpServer.layerServices),
        Layer.provideMerge(CloudflareTracer.layer)
      ),
      { disableLogger: true }
    );
    state.blockConcurrencyWhile(http.ready);
    this.#http = http;
  }

  override fetch(request: Request): Promise<Response> {
    return this.#http.handler(request);
  }
}
