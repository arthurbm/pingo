import { DurableObject } from "cloudflare:workers";
import { CloudflareTracer } from "@effect/platform-cloudflare";
import { SqliteClient } from "@effect/sql-sqlite-do";
import { LIVE_PATH, PingoApi } from "@pingo/domain";
import { Effect, Layer } from "effect";
import {
  HttpRouter,
  HttpServer,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";
import { HttpApiBuilder } from "effect/http-api";
import { Access } from "./access.ts";
import { Browsers } from "./browsers.ts";
import { SESSION_HEADER } from "./identity.ts";
import { closeConnections, LiveSockets } from "./live-sockets.ts";
import { migrations } from "./migrations.ts";
import { Notes } from "./notes.ts";

/** The **Session** behind this request. */
const currentSession = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  return (
    request.headers[SESSION_HEADER] ??
    (yield* Effect.die("The Worker forwards every request with a session"))
  );
});

/** What the **Session** behind this request may access, as of now. */
const currentAccess = Effect.gen(function* () {
  const session = yield* currentSession;
  const access = yield* Access;
  return { access: yield* access.of(session), session };
});

const NoteHandlers = HttpApiBuilder.group(
  PingoApi,
  "notes",
  Effect.fn(function* (handlers) {
    const access = yield* Access;
    const notes = yield* Notes;
    const live = yield* LiveSockets;
    return handlers.handleAll({
      write: Effect.fn(
        function* ({ params, payload }) {
          const session = yield* currentAccess;
          const { receipt, written } = yield* notes.write(
            session.access,
            params.id,
            payload
          );
          if (written) {
            yield* live.broadcast(
              { _tag: "NoteWritten", note: written },
              (reader) => reader.mayRead(written)
            );
          }
          return receipt;
        },
        Effect.catchTag("SqlError", Effect.die),
        Effect.provideService(Access, access)
      ),
    });
  })
);

const BrowserHandlers = (owner: string) =>
  HttpApiBuilder.group(
    PingoApi,
    "browser",
    Effect.fn(function* (handlers) {
      const access = yield* Access;
      const browsers = yield* Browsers;
      return handlers.handleAll({
        activate: () =>
          Effect.map(
            Effect.flatMap(currentSession, browsers.activate),
            (recoveryCode) => ({ recoveryCode })
          ),
        confirmRecoveryCode: ({ payload }) =>
          Effect.flatMap(currentSession, (browser) =>
            browsers.confirmRecoveryCode(browser, payload.recoveryCode)
          ),
        current: Effect.fn(function* () {
          const session = yield* currentSession;
          const { personal } = yield* access
            .of(session)
            .pipe(
              Effect.catchTag("Unapproved", () =>
                Effect.succeed({ personal: false })
              )
            );
          return { owner, personal, status: yield* browsers.status(session) };
        }),
      });
    })
  );

const LiveRoute = HttpRouter.add(
  "GET",
  LIVE_PATH,
  Effect.gen(function* () {
    const { access, session } = yield* currentAccess;
    const notes = yield* Notes;
    const live = yield* LiveSockets;
    return yield* live.accept(session, {
      _tag: "Snapshot",
      notes: yield* Effect.orDie(notes.list(access)),
    });
  }).pipe(
    Effect.catchTag("Unapproved", () =>
      Effect.succeed(HttpServerResponse.empty({ status: 403 }))
    )
  )
);

const routes = (owner: string) =>
  Layer.mergeAll(
    HttpApiBuilder.layer(PingoApi).pipe(
      Layer.provide([BrowserHandlers(owner), NoteHandlers])
    ),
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
      // The Worker addresses every owner's object by name.
      routes(state.id.name ?? "").pipe(
        Layer.provideMerge(
          Layer.merge(Notes.layer, LiveSockets.layer(state)).pipe(
            Layer.provideMerge(Access.layer),
            Layer.provideMerge(Browsers.layer)
          )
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

  /** Ends the live connections of a browser that signed out. */
  disconnect(session: string): void {
    closeConnections(this.ctx, session);
  }
}
