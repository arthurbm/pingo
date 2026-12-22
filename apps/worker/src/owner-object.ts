import { DurableObject } from "cloudflare:workers";
import { CloudflareTracer } from "@effect/platform-cloudflare";
import { SqliteClient } from "@effect/sql-sqlite-do";
import {
  LIVE_PATH,
  PingoApi,
  Unapproved,
  Unauthenticated,
} from "@pingo/domain";
import { Effect, Layer, ManagedRuntime, Schema } from "effect";
import { HttpRouter, HttpServer, HttpServerResponse } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";
import { Access } from "./access.ts";
import { BrowserHandlers, BrowsersHandlers } from "./browser-handlers.ts";
import { Browsers } from "./browsers.ts";
import { Collections } from "./collections.ts";
import {
  currentAccess,
  currentConnection,
  currentSession,
} from "./current-session.ts";
import {
  announceArrivals,
  announceCollections,
  Deadlines,
} from "./deadlines.ts";
import { Departure } from "./departure.ts";
import { Grants } from "./grants.ts";
import { CURRENT, routeOf } from "./identity.ts";
import { connectionOf, LiveSockets } from "./live-sockets.ts";
import { migrations } from "./migrations.ts";
import { Notes } from "./notes.ts";
import { isForThisObject, otherVersion, signed } from "./object-contract.ts";
import type { Session } from "./session.ts";
import { isRestricted } from "./session.ts";

const encodeUnauthenticated = Schema.encodeSync(Unauthenticated);

const NoteHandlers = HttpApiBuilder.group(
  PingoApi,
  "notes",
  Effect.fn(function* (handlers) {
    const access = yield* Access;
    const deadlines = yield* Deadlines;
    const notes = yield* Notes;
    const live = yield* LiveSockets;
    return handlers.handleAll({
      write: Effect.fn(
        function* ({ params, payload }) {
          const { before, receipt, written } = yield* notes.write(
            yield* currentAccess,
            params.id,
            payload
          );
          if (written) {
            yield* live.broadcast((reader) => {
              if (reader.mayRead(written)) {
                return { _tag: "NoteWritten", note: written.note };
              }
              return before && reader.mayRead(before)
                ? { _tag: "NoteRemoved", id: written.note.id }
                : undefined;
            });
            if (written.hold) {
              yield* deadlines.schedule;
            }
          }
          return receipt;
        },
        Effect.catchTag("SqlError", Effect.die),
        Effect.provideService(Access, access)
      ),
    });
  })
);

const CollectionHandlers = HttpApiBuilder.group(
  PingoApi,
  "collections",
  Effect.fn(function* (handlers) {
    const access = yield* Access;
    const collections = yield* Collections;
    const live = yield* LiveSockets;
    return handlers.handleAll({
      create: Effect.fn(
        function* ({ params, payload }) {
          const { personal } = yield* currentAccess;
          if (!personal) {
            return yield* new Unapproved();
          }
          if (yield* collections.create(params.id, payload)) {
            yield* announceCollections.pipe(
              Effect.provideService(Collections, collections),
              Effect.provideService(LiveSockets, live)
            );
          }
        },
        Effect.catchTag("SqlError", Effect.die),
        Effect.provideService(Access, access)
      ),
    });
  })
);

const AccountHandlers = HttpApiBuilder.group(
  PingoApi,
  "account",
  Effect.fn(function* (handlers) {
    const departure = yield* Departure;
    return handlers.handleAll({
      delete: Effect.fn(function* () {
        yield* departure.start(yield* currentSession);
        // It is deleted from here on, even if erasing it has to be repeated.
        yield* departure.settle;
      }),
    });
  })
);

const LiveRoute = HttpRouter.add(
  "GET",
  LIVE_PATH,
  Effect.gen(function* () {
    const access = yield* currentAccess;
    const browsers = yield* Browsers;
    const collections = yield* Collections;
    const connection = yield* currentConnection;
    const deadlines = yield* Deadlines;
    const live = yield* LiveSockets;
    const notes = yield* Notes;
    // Nothing may wait between reading these and opening the connection, or it
    // would miss what happens meanwhile.
    const response = yield* live.accept(connection, {
      _tag: "Snapshot",
      arrivals: (yield* browsers.arrivals)(connection.session),
      collections: (yield* Effect.orDie(collections.seenBy))(access),
      notes: yield* Effect.orDie(notes.list(access)),
      requests: [],
    });
    yield* deadlines.schedule;
    return response;
  }).pipe(
    Effect.catchTag("Unapproved", () =>
      Effect.succeed(HttpServerResponse.empty({ status: 403 }))
    )
  )
);

const routes = (owner: string) =>
  Layer.mergeAll(
    HttpApiBuilder.layer(PingoApi).pipe(
      Layer.provide([
        AccountHandlers,
        BrowserHandlers(owner),
        BrowsersHandlers(owner),
        CollectionHandlers,
        NoteHandlers,
      ])
    ),
    LiveRoute
  );

/** What the object knows and does, whoever asks: a request or its own alarm. */
const services = (state: DurableObjectState) =>
  Layer.merge(Deadlines.layer(state), Departure.layer(state)).pipe(
    Layer.provideMerge(Layer.merge(Notes.layer, LiveSockets.layer(state))),
    Layer.provideMerge(Access.layer),
    Layer.provideMerge(Browsers.layer),
    Layer.provideMerge(Collections.layer),
    Layer.provideMerge(Grants.layer),
    Layer.provide(migrations),
    Layer.provide(SqliteClient.layer({ storage: state.storage })),
    Layer.provideMerge(CloudflareTracer.layer)
  );

/**
 * Everything one owner has, and the only place their data is served from. The
 * Worker has already identified the owner before a request gets here.
 */
export class OwnerObject extends DurableObject {
  readonly #http: { readonly handler: (request: Request) => Promise<Response> };
  readonly #run: <A>(
    effect: Effect.Effect<A, never, Layer.Success<ReturnType<typeof services>>>
  ) => Promise<A>;

  constructor(state: DurableObjectState, env: Env) {
    super(state, env);
    const layer = services(state);
    const memoMap = Layer.makeMemoMapUnsafe();
    const http = HttpRouter.toWebHandler(
      // The Worker addresses every owner's object by name.
      routes(state.id.name ?? "").pipe(
        Layer.provideMerge(layer),
        Layer.provide(HttpServer.layerServices)
      ),
      { disableLogger: true, memoMap }
    );
    state.blockConcurrencyWhile(http.ready);
    this.#http = http;
    this.#run = ManagedRuntime.make(layer, { memoMap }).runPromise;
  }

  override async fetch(request: Request): Promise<Response> {
    return isForThisObject(request)
      ? signed(await this.#answer(request))
      : otherVersion();
  }

  async #answer(request: Request): Promise<Response> {
    const stage = await this.#departure();
    // Until its sign is in D1, a browser still learns here that access ended.
    return stage === "staying" ||
      (stage === "leaving" && routeOf(request) === CURRENT)
      ? this.#http.handler(request)
      : Response.json(encodeUnauthenticated(new Unauthenticated()), {
          status: 401,
        });
  }

  override async alarm(): Promise<void> {
    if ((await this.#departure()) === "staying") {
      await this.#run(
        Effect.flatMap(Deadlines, (deadlines) => deadlines.settle)
      );
    }
  }

  /** Goes on with the deletion of the account, if somebody asked for it. */
  #departure() {
    return this.#run(
      Effect.flatMap(Departure, (departure) => departure.settle)
    );
  }

  /** Pingo was closed there, so this was the last time it was used. */
  override async webSocketClose(socket: WebSocket): Promise<void> {
    if ((await this.#departure()) === "staying") {
      await this.#run(
        Effect.flatMap(Browsers, (browsers) =>
          browsers.used(connectionOf(socket).session)
        )
      );
    }
  }

  /** The browser signed out: nothing more reaches it. */
  async leave(session: Session): Promise<void> {
    if ((await this.#departure()) !== "staying") {
      return;
    }
    await this.#run(
      Effect.gen(function* () {
        const browsers = yield* Browsers;
        const live = yield* LiveSockets;
        yield* browsers.leave(session);
        yield* live.close([session]);
        yield* isRestricted(session) ? announceCollections : announceArrivals;
      })
    );
  }
}
