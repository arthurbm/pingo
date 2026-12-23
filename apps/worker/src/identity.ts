import { Unauthenticated } from "@pingo/domain";
import { Effect } from "effect";
import { bindLogin, leadToOwner, ownerOf } from "./browser-owners.ts";
import type { Credential } from "./credential.ts";
import { credentialFor, credentialOf } from "./credential.ts";
import { login } from "./login.ts";
import type { Session } from "./session.ts";
import { isRestricted, personalSession, workSession } from "./session.ts";

/**
 * Tells the owner's object which **Session** a request belongs to. The Worker
 * always overwrites it, so a browser cannot choose its own.
 */
export const SESSION_HEADER = "x-pingo-session";

/** Tells it when what identified the request began, in milliseconds. */
export const LOGIN_START_HEADER = "x-pingo-login-start";

/** Tells it when that ends, in milliseconds. */
export const LOGIN_EXPIRY_HEADER = "x-pingo-login-expiry";

/** Whose data a request may reach, and through which **Session**. */
export interface Identity {
  /** The owner deleted the account. Nothing is left to ask but this. */
  readonly accountEnded?: boolean;
  /** `Set-Cookie` values for the answer. */
  readonly cookies: readonly string[];
  /**
   * When what identified the browser ends, in milliseconds since 1970. Zero is
   * a personal browser without a login, which may only hear that it was ended.
   */
  readonly loginExpiresAt: number;
  readonly loginStartedAt: number;
  /** Names the owner's object. */
  readonly owner: string;
  /** Identifies the browser, not the login, because access outlives a login. */
  readonly session: Session;
}

export type Identify = (
  request: Request
) => Effect.Effect<Identity, Unauthenticated>;

export const ENTRY = "POST /api/browser/entry";
/** Where a browser asks how it stands. */
export const CURRENT = "GET /api/browser";

export const routeOf = (request: Request) =>
  `${request.method} ${new URL(request.url).pathname}`;

/**
 * A browser without a login, found by its own credential: a work browser that
 * somebody let in, or a personal one whose access ended, together with its login.
 */
const withoutLogin = Effect.fnUntraced(function* (
  { cookie }: Credential,
  sessions: readonly Session[]
) {
  const found = yield* ownerOf(sessions);
  return found
    ? {
        accountEnded: found.accountEnded === 1,
        cookies: [cookie],
        loginExpiresAt: isRestricted(found.session) ? found.forgetAt : 0,
        loginStartedAt: 0,
        owner: found.owner,
        session: found.session,
      }
    : undefined;
});

/**
 * Finds whose browser this is: by its login with Google, or by its credential
 * when it is a work browser that somebody let in.
 */
export const knownBrowser: Identify = Effect.fn("knownBrowser")(
  function* (request) {
    const { headers, response } = yield* Effect.promise(() =>
      login().api.getSession({
        headers: request.headers,
        // A live connection cannot answer with the renewed cookie.
        query: { disableRefresh: request.headers.has("upgrade") },
        returnHeaders: true,
      })
    );
    const route = routeOf(request);
    const google =
      response?.session.signInMethod === "google" ? response : undefined;
    const sent = yield* credentialOf(request);
    // A login that no browser used yet may ask where it stands before it has a
    // credential, and only gets one when the app enters.
    const isUnused = google !== undefined && !google.session.browser;
    const credential =
      sent ??
      (route === ENTRY || (route === CURRENT && isUnused)
        ? yield* credentialFor(request)
        : undefined);
    if (!credential) {
      return yield* new Unauthenticated();
    }
    if (google) {
      const { browser, createdAt, expiresAt, id } = google.session;
      const identity = {
        loginExpiresAt: expiresAt.getTime(),
        loginStartedAt: createdAt.getTime(),
        owner: google.user.id,
        session: personalSession(credential.hash),
      };
      if (!sent && route === CURRENT) {
        return { ...identity, cookies: headers.getSetCookie() };
      }
      // One login is one browser, so ending the browser leaves no login behind.
      if (
        browser !== identity.session &&
        !(yield* bindLogin(id, identity.session))
      ) {
        return yield* new Unauthenticated();
      }
      return {
        ...identity,
        cookies: [...headers.getSetCookie(), credential.cookie],
      };
    }
    const work = workSession(credential.hash);
    // An ended personal browser is only told so, and may do nothing else.
    const known = yield* withoutLogin(
      credential,
      route === CURRENT ? [work, personalSession(credential.hash)] : [work]
    );
    if (known) {
      return known;
    }
    if (response) {
      // A work browser from before ADR 0009, which signed in with an email PIN.
      // Its access lasts as long as it was given for, so from here on it finds
      // its owner without that login.
      const statement = yield* leadToOwner(work, response.user.id);
      yield* Effect.promise(() => statement.run());
      const moved = yield* withoutLogin(credential, [work]);
      if (moved) {
        return moved;
      }
    }
    return yield* new Unauthenticated();
  }
);
