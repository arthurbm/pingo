import { Unauthenticated } from "@pingo/domain";
import { Effect } from "effect";
import { Cookies } from "effect/http";
import { login } from "./login.ts";
import type { Session } from "./session.ts";
import { sessionOf } from "./session.ts";

/**
 * Tells the owner's object which **Session** a request belongs to. The Worker
 * always overwrites it, so a browser cannot choose its own.
 */
export const SESSION_HEADER = "x-pingo-session";

/** Tells it when the login behind the request expires, in milliseconds. */
export const LOGIN_EXPIRY_HEADER = "x-pingo-login-expiry";

/** Whose data a request may reach, and through which **Session**. */
export interface Identity {
  /** `Set-Cookie` values for the answer. */
  readonly cookies: readonly string[];
  /** When the login expires, in milliseconds since 1970. */
  readonly loginExpiresAt: number;
  /** Names the owner's object. */
  readonly owner: string;
  /**
   * Identifies the browser, not the login, because trust outlives a login. It
   * is a hash, so it can be stored and shown without giving access. A login by
   * email PIN gives the same browser another one. See `sessionOf`.
   */
  readonly session: Session;
}

export type Identify = (
  request: Request
) => Effect.Effect<Identity, Unauthenticated>;

/**
 * The browser's own credential, apart from the login. The owner's object trusts
 * it by hash. Without a login it opens nothing.
 */
const BROWSER_COOKIE = "__Host-pingo-browser";
/** The longest a browser keeps a cookie. Every start of the app renews it. */
const BROWSER_COOKIE_SECONDS = 400 * 24 * 60 * 60;
const CREDENTIAL = /^[\w-]{43}$/u;

/**
 * How the app asks to become one of the owner's browsers. Only these give a
 * browser its credential, and the Worker refuses them from any other origin.
 *
 * Any other request may lack the credential although the browser has one: a
 * link on another site sends the login, whose cookie is `Lax`, and not this
 * one. A new credential in the answer would replace it and end the trust.
 */
const ASKS_FOR_ACCESS = new Set([
  "POST /api/browser/activation",
  "POST /api/browser/recovery",
  "POST /api/browser/request",
]);

const newCredential = () =>
  crypto.getRandomValues(new Uint8Array(32)).toBase64({
    alphabet: "base64url",
    omitPadding: true,
  });

const hashOf = async (credential: string) => {
  const bytes = new TextEncoder().encode(credential);
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).toHex();
};

/**
 * Requires a login. Without a credential, the browser is one that nobody knows,
 * and it only gets one when the app asks for access.
 */
export const signedInBrowser: Identify = Effect.fn("signedInBrowser")(
  function* (request) {
    const { headers, response } = yield* Effect.promise(() =>
      login().api.getSession({
        headers: request.headers,
        // A live connection cannot answer with the renewed cookie.
        query: { disableRefresh: request.headers.has("upgrade") },
        returnHeaders: true,
      })
    );
    if (!response) {
      return yield* new Unauthenticated();
    }
    const saved = Cookies.parseHeader(request.headers.get("cookie") ?? "")[
      BROWSER_COOKIE
    ];
    const known = saved !== undefined && CREDENTIAL.test(saved);
    const credential = known ? saved : newCredential();
    const { pathname } = new URL(request.url);
    const kept = known || ASKS_FOR_ACCESS.has(`${request.method} ${pathname}`);
    return {
      cookies: [
        ...headers.getSetCookie(),
        ...(kept
          ? [
              `${BROWSER_COOKIE}=${credential}; Max-Age=${BROWSER_COOKIE_SECONDS}; Path=/; HttpOnly; Secure; SameSite=Strict`,
            ]
          : []),
      ],
      loginExpiresAt: response.session.expiresAt.getTime(),
      owner: response.user.id,
      session: sessionOf(
        yield* Effect.promise(() => hashOf(credential)),
        response.session.signInMethod
      ),
    };
  }
);
