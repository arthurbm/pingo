import { Unapproved } from "@pingo/domain";
import { Effect } from "effect";
import { HttpServerRequest } from "effect/http";
import { Access } from "./access.ts";
import { describeBrowser } from "./browser-description.ts";
import { LOGIN_EXPIRY_HEADER, SESSION_HEADER } from "./identity.ts";
import { isRestricted, Session } from "./session.ts";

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

/** That **Session**, when Google vouched for the person. An email PIN is not enough. */
export const personalSession = Effect.flatMap(currentSession, (session) =>
  isRestricted(session)
    ? Effect.fail(new Unapproved())
    : Effect.succeed(session)
);

/** That **Session**, with what a live connection must remember. */
export const currentConnection = Effect.all({
  loginExpiresAt: Effect.map(headerOf(LOGIN_EXPIRY_HEADER), Number),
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
