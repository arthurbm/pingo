import { PingoApi, Unauthenticated } from "@pingo/domain";
import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import { Access } from "./access.ts";
import { endLogins, endOtherLogins } from "./browser-owners.ts";
import { Browsers } from "./browsers.ts";
import { Collections } from "./collections.ts";
import {
  currentConnection,
  currentDescription,
  currentSession,
} from "./current-session.ts";
import {
  announceArrivals,
  announceCollections,
  Deadlines,
} from "./deadlines.ts";
import { LiveSockets } from "./live-sockets.ts";
import { isRestricted, Session } from "./session.ts";
import {
  closeApproved,
  findRequest,
  openRequest,
  refuseRequest,
  takeRequest,
} from "./work-requests.ts";

/** What this browser is to its owner, and how it gets in. */
export const BrowserHandlers = (owner: string) =>
  HttpApiBuilder.group(
    PingoApi,
    "browser",
    Effect.fn(function* (handlers) {
      const access = yield* Access;
      const browsers = yield* Browsers;
      const live = yield* LiveSockets;

      const describe = Effect.gen(function* () {
        const { loginExpiresAt, loginStartedAt, session } =
          yield* currentConnection;
        const status = yield* browsers.status(session, loginStartedAt);
        // Without a login, a personal browser only hears that it lost access.
        if (loginExpiresAt === 0 && status._tag !== "Ended") {
          return yield* new Unauthenticated();
        }
        const { personal } = yield* access
          .of(session)
          .pipe(
            Effect.catchTag("Unapproved", () =>
              Effect.succeed({ personal: false })
            )
          );
        return { owner, personal, restricted: isRestricted(session), status };
      });

      return handlers.handleAll({
        current: Effect.fn(function* () {
          const current = yield* describe;
          yield* browsers.used(
            yield* currentSession,
            yield* currentDescription
          );
          return current;
        }),
        enter: Effect.fn(function* () {
          const { loginStartedAt, session } = yield* currentConnection;
          const isNew = yield* browsers.enter(
            session,
            yield* currentDescription,
            loginStartedAt
          );
          if (isNew) {
            yield* announceArrivals.pipe(
              Effect.provideService(Browsers, browsers),
              Effect.provideService(LiveSockets, live)
            );
          }
          return yield* describe;
        }),
      });
    })
  );

/** Decisions about the owner's other browsers. */
export const BrowsersHandlers = (owner: string) =>
  HttpApiBuilder.group(
    PingoApi,
    "browsers",
    Effect.fn(function* (handlers) {
      const browsers = yield* Browsers;
      const live = yield* LiveSockets;
      const collections = yield* Collections;
      const deadlines = yield* Deadlines;

      /** Closes the connections of whoever gained or lost access. */
      const settle = Effect.fnUntraced(
        function* (sessions: readonly Session[]) {
          yield* live.close(sessions);
          if (sessions.some(isRestricted)) {
            yield* announceCollections();
          }
          if (!sessions.every(isRestricted)) {
            yield* announceArrivals;
          }
        },
        Effect.provideService(Browsers, browsers),
        Effect.provideService(Collections, collections),
        Effect.provideService(LiveSockets, live)
      );
      const decider = Effect.gen(function* () {
        const session = yield* currentSession;
        yield* browsers.requireTrusted(session);
        return session;
      });

      return handlers.handleAll({
        approve: Effect.fn(function* ({ params, payload }) {
          const by = yield* decider;
          // Taken first, so that of two people only one gives access. What
          // fails after that can be tried again by the same one.
          const request = yield* takeRequest(params.id, owner);
          yield* browsers.restrict(by, request.session, request, payload);
          yield* closeApproved(request, owner);
          yield* deadlines.schedule;
          yield* settle([request.session]);
        }),
        // The access ends before the login, so nothing depends on the second.
        // Trying again finishes what failed.
        end: Effect.fn(function* ({ params }) {
          const by = yield* currentSession;
          const browser = Session.make(params.id);
          const ended = yield* browsers.end(by, browser);
          yield* settle(ended);
          if (browser !== by) {
            const over = yield* browsers.ended;
            yield* endLogins(
              owner,
              over.filter(({ id }) => id === browser)
            );
          }
        }),
        endOthers: Effect.fn(function* () {
          const by = yield* currentSession;
          const ended = yield* browsers.endOthers(by);
          yield* settle(ended);
          // Not only the ones of this time: the last try may have failed here.
          const over = yield* browsers.ended;
          yield* endLogins(
            owner,
            over.filter(({ id }) => id !== by)
          );
          yield* endOtherLogins(owner, by);
        }),
        findRequest: Effect.fn(function* ({ payload }) {
          yield* decider;
          return yield* findRequest(payload.code, owner);
        }),
        list: Effect.fn(function* () {
          const session = yield* currentSession;
          const list = yield* browsers.list(session);
          const connected = yield* live.connected;
          return list.map((approved) => ({
            ...approved,
            connected: connected.has(approved.id),
            current: approved.id === session,
          }));
        }),
        refuse: Effect.fn(function* ({ params }) {
          yield* decider;
          yield* refuseRequest(params.id, owner);
        }),
        request: Effect.fn(function* ({ params }) {
          yield* decider;
          return yield* openRequest(params.id, owner);
        }),
        seeArrivals: Effect.fn(function* ({ payload }) {
          yield* browsers.seeArrivals(yield* currentSession, payload.until);
          yield* announceArrivals.pipe(
            Effect.provideService(Browsers, browsers),
            Effect.provideService(LiveSockets, live)
          );
        }),
      });
    })
  );
