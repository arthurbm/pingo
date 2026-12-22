import { Effect } from "effect";
import { Cookies } from "effect/http";

/**
 * The browser's own credential, apart from any login. Its hash names the
 * browser. By itself it opens nothing: an owner has to let the browser in.
 */
const BROWSER_COOKIE = "__Host-pingo-browser";
/** The longest a browser keeps a cookie. Every start of the app renews it. */
const BROWSER_COOKIE_SECONDS = 400 * 24 * 60 * 60;
const CREDENTIAL = /^[\w-]{43}$/u;

const setCookie = (credential: string, seconds: number) =>
  `${BROWSER_COOKIE}=${credential}; Max-Age=${seconds}; Path=/; HttpOnly; Secure; SameSite=Strict`;

/** Takes the credential away from a browser that signed out. */
export const DROP_CREDENTIAL = setCookie("", 0);

const newCredential = () =>
  crypto.getRandomValues(new Uint8Array(32)).toBase64({
    alphabet: "base64url",
    omitPadding: true,
  });

const hashOf = async (credential: string) => {
  const bytes = new TextEncoder().encode(credential);
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).toHex();
};

export interface Credential {
  /** `Set-Cookie`, which gives it to the browser or keeps it for longer. */
  readonly cookie: string;
  /** It can be stored and shown without giving access. */
  readonly hash: string;
}

const describe = (credential: string) =>
  Effect.promise(
    async (): Promise<Credential> => ({
      cookie: setCookie(credential, BROWSER_COOKIE_SECONDS),
      hash: await hashOf(credential),
    })
  );

/** What the browser sent, if anything. */
export const credentialOf = Effect.fn("credentialOf")(function* (
  request: Request
) {
  const saved = Cookies.parseHeader(request.headers.get("cookie") ?? "")[
    BROWSER_COOKIE
  ];
  return saved !== undefined && CREDENTIAL.test(saved)
    ? yield* describe(saved)
    : undefined;
});

/**
 * The same, or a new one. Only for requests that the app itself makes, which
 * the Worker refuses from any other origin.
 *
 * Any other request may lack the credential although the browser has one: a
 * link on another site sends the login, whose cookie is `Lax`, and not this
 * one. A new credential in the answer would replace it and end the access.
 */
export const credentialFor = Effect.fn("credentialFor")(function* (
  request: Request
) {
  return (yield* credentialOf(request)) ?? (yield* describe(newCredential()));
});
