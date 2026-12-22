import { PingoApi, WAITING_PATH } from "@pingo/domain";
import { Effect } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";
import { Access } from "./access.ts";
import { AccessRequests } from "./access-requests.ts";
import { Browsers } from "./browsers.ts";
import {
  currentConnection,
  currentDescription,
  currentSession,
} from "./current-session.ts";
import { announceRequests, Deadlines } from "./deadlines.ts";
import { LiveSockets } from "./live-sockets.ts";

/** What this browser is to its owner, and how it gets in. */
export const BrowserHandlers = (owner: string) =>
  HttpApiBuilder.group(
    PingoApi,
    "browser",
    Effect.fn(function* (handlers) {
      const access = yield* Access;
      const browsers = yield* Browsers;
      const deadlines = yield* Deadlines;
      const live = yield* LiveSockets;
      const requests = yield* AccessRequests;
      const announce = announceRequests.pipe(
        Effect.provideService(LiveSockets, live),
        Effect.provideService(AccessRequests, requests)
      );

      return handlers.handleAll({
        activate: Effect.fn(function* () {
          return {
            recoveryCode: yield* browsers.activate(
              yield* currentSession,
              yield* currentDescription
            ),
          };
        }),
        ask: Effect.fn(function* () {
          const browser = yield* currentSession;
          const givenWay = yield* requests.ask(
            browser,
            yield* currentDescription
          );
          if (givenWay) {
            yield* deadlines.schedule;
            yield* live.close(givenWay);
            yield* announce;
          }
          return yield* requests.status(browser);
        }),
        confirmRecoveryCode: ({ payload }) =>
          Effect.flatMap(currentSession, (browser) =>
            browsers.confirmRecoveryCode(browser, payload.recoveryCode)
          ),
        current: Effect.fn(function* () {
          const session = yield* currentSession;
          yield* browsers.used(session, yield* currentDescription);
          const { personal } = yield* access
            .of(session)
            .pipe(
              Effect.catchTag("Unapproved", () =>
                Effect.succeed({ personal: false })
              )
            );
          return { owner, personal, status: yield* requests.status(session) };
        }),
        recover: Effect.fn(function* ({ payload }) {
          const browser = yield* currentSession;
          const { code, ended } = yield* browsers.recover(
            browser,
            yield* currentDescription,
            payload.recoveryCode
          );
          yield* live.close([browser, ...ended]);
          return { recoveryCode: code };
        }),
      });
    })
  );

/** Decisions about the owner's other browsers. */
export const BrowsersHandlers = HttpApiBuilder.group(
  PingoApi,
  "browsers",
  Effect.fn(function* (handlers) {
    const browsers = yield* Browsers;
    const live = yield* LiveSockets;
    const requests = yield* AccessRequests;
    const announce = announceRequests.pipe(
      Effect.provideService(LiveSockets, live),
      Effect.provideService(AccessRequests, requests)
    );

    return handlers.handleAll({
      approve: Effect.fn(function* ({ params }) {
        const browser = yield* requests.approve(
          yield* currentSession,
          params.id
        );
        yield* live.close([browser]);
        yield* announce;
      }),
      end: Effect.fn(function* ({ params }) {
        yield* live.close(
          yield* browsers.end(yield* currentSession, params.id)
        );
      }),
      endOthers: Effect.fn(function* () {
        yield* live.close(yield* browsers.endOthers(yield* currentSession));
        yield* announce;
      }),
      list: Effect.fn(function* () {
        const session = yield* currentSession;
        const list = yield* browsers.list(session);
        const connected = yield* live.connected;
        return list.map((approved) => ({
          ...approved,
          access: { _tag: "Personal" as const },
          connected: connected.has(approved.id),
          current: approved.id === session,
        }));
      }),
      refuse: Effect.fn(function* ({ params }) {
        const browser = yield* requests.refuse(
          yield* currentSession,
          params.id
        );
        yield* live.close([browser]);
        yield* announce;
      }),
    });
  })
);

/** See `WAITING_PATH`. */
export const WaitingRoute = HttpRouter.add(
  "GET",
  WAITING_PATH,
  Effect.gen(function* () {
    const connection = yield* currentConnection;
    const deadlines = yield* Deadlines;
    const live = yield* LiveSockets;
    const requests = yield* AccessRequests;
    const { _tag } = yield* requests.status(connection.session);
    if (_tag !== "AwaitingApproval") {
      // Decided before the connection opened.
      return HttpServerResponse.empty({ status: 409 });
    }
    const response = yield* live.accept(connection);
    yield* deadlines.schedule;
    return response;
  })
);
