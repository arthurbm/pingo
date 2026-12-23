import { Unapproved } from "@pingo/domain";
import { Effect } from "effect";
import { HttpServerRequest } from "effect/http";
import { Access } from "./access.ts";
import { describeBrowser } from "./browser-description.ts";
import {
  LOGIN_EXPIRY_HEADER,
  LOGIN_START_HEADER,
  SESSION_HEADER,
} from "./identity.ts";
import { Session } from "./session.ts";

const headerOf = (name: string) =>
  Effect.flatMap(HttpServerRequest.HttpServerRequest, ({ headers }) => {
    const value = headers[name];
    return value === undefined
      ? Effect.die(`The Worker forwards every request with ${name}`)
      : Effect.succeed(value);
  });

/** The **Session** behind this request. */
export const currentSession = Effect.map(headerOf(SESSION_HEADER), (name) =>
  Session.make(name)
);

/** That **Session**, with how long its login lasts. See `Identity`. */
export const currentConnection = Effect.all({
  loginExpiresAt: Effect.map(headerOf(LOGIN_EXPIRY_HEADER), Number),
  loginStartedAt: Effect.map(headerOf(LOGIN_START_HEADER), Number),
  session: currentSession,
});

/** What to call the browser behind this request. */
export const currentDescription = Effect.map(
  HttpServerRequest.HttpServerRequest,
  ({ headers }) => describeBrowser(headers["user-agent"])
);

/** What the **Session** behind this request may access, as of now. */
export const currentAccess = Effect.gen(function* () {
  const access = yield* Access;
  return yield* access.of(yield* currentSession);
});

/**
 * The same, for what only a personal browser may do. It refuses before anything
 * looks at the request, so that nobody can ask with a guess.
 */
export const personalAccess = Effect.gen(function* () {
  const access = yield* currentAccess;
  return access.personal ? access : yield* new Unapproved();
});
