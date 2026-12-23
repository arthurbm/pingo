import { env, exports } from "cloudflare:workers";
import { CloudflareTracer } from "@effect/platform-cloudflare";
import {
  CurrentBrowser,
  OWNER_HEADER,
  OWNER_PARAMETER,
  SIGN_IN_PATH,
  TOO_MANY_REQUESTS,
  TooManyAttempts,
  Unauthenticated,
} from "@pingo/domain";
import { Effect, Schema } from "effect";
import { countAttempt } from "./attempts.ts";
import { forgetBrowser } from "./browser-owners.ts";
import { credentialFor, DROP_CREDENTIAL } from "./credential.ts";
import type { Identify } from "./identity.ts";
import {
  CURRENT,
  ENTRY,
  LOGIN_EXPIRY_HEADER,
  LOGIN_START_HEADER,
  routeOf,
  SESSION_HEADER,
} from "./identity.ts";
import {
  isFromApp,
  LOGIN_PATH,
  RETURN_PATH,
  SIGN_OUT_PATH,
  START_PATH,
  serveLogin,
} from "./login-routes.ts";
import { networkOf } from "./network.ts";
import { isSigned, otherVersion, toObject } from "./object-contract.ts";
import { PAGE_HEADERS } from "./page-headers.ts";
import { isRestricted } from "./session.ts";
import { sitePage } from "./site.ts";
import { serveWork, WORK_PATH } from "./work-routes.ts";

const encodeUnauthenticated = Schema.encodeSync(Unauthenticated);
const encodeCurrent = Schema.encodeSync(CurrentBrowser);
const encodeTooMany = Schema.encodeSync(TooManyAttempts);
const SAFE_METHODS = new Set(["GET", "HEAD"]);

const APP = new URL(env.APP_ORIGIN);

/**
 * Whether a request may only come from the app itself. A page elsewhere,
 * including another subdomain, can send these with the person's cookies.
 */
const needsOrigin = (request: Request) =>
  !SAFE_METHODS.has(request.method) || request.headers.has("upgrade");

/**
 * What may come without saying whose page sent it. The first two are how a page
 * learns it. Apps from before ADR 0010 sign out without it, which at worst makes
 * somebody else sign in again. See ADR 0007.
 */
const MAY_BE_UNNAMED = new Set([CURRENT, ENTRY, `POST ${SIGN_OUT_PATH}`]);

/**
 * Whether the page that sent this is of the owner signed in now. Another person
 * may have signed in since it opened, from a second window, and nothing it asks
 * may then touch their account. A route is refused until it is listed above.
 */
const isOfOwner = (request: Request, owner: string) => {
  const named =
    request.headers.get(OWNER_HEADER) ??
    new URL(request.url).searchParams.get(OWNER_PARAMETER);
  return named === null
    ? MAY_BE_UNNAMED.has(routeOf(request))
    : named === owner;
};

/** Refuses one request too many. Counting them writes nothing. */
const allow = Effect.fnUntraced(function* (
  limiter: RateLimit,
  key: string,
  { period }: { readonly period: number }
) {
  const { success } = yield* Effect.promise(() => limiter.limit({ key }));
  if (!success) {
    return yield* new TooManyAttempts({ seconds: period });
  }
});

/** The Worker. `identify` is how a request proves whose it is. */
export const makeWorker = (identify: Identify) => {
  /**
   * Identifies the owner and hands the request to their Durable Object, which
   * serves the whole HTTP and WebSocket contract next to its data.
   */
  const forward = Effect.fn("Worker.forward")(function* (request: Request) {
    const {
      accountEnded,
      cookies,
      loginExpiresAt,
      loginStartedAt,
      owner,
      session,
    } = yield* identify(request);
    if (!isOfOwner(request, owner)) {
      return yield* new Unauthenticated();
    }
    // Only a login proves that the person still wants this browser in. The
    // others may have lost their access, which only the object knows, so what
    // they ask is never at the person's expense.
    const isPersonal = loginExpiresAt > 0 && !isRestricted(session);
    yield* allow(
      env.PERSON_REQUESTS,
      isPersonal ? owner : session,
      env.LIMITS.person.requests
    );
    if (accountEnded) {
      // Asking the object would only bring an empty one to life.
      return routeOf(request) === CURRENT
        ? Response.json(
            encodeCurrent({
              owner,
              personal: false,
              restricted: isRestricted(session),
              status: { _tag: "Ended", accountDeleted: true },
            }),
            { headers: cookies.map((cookie) => ["set-cookie", cookie]) }
          )
        : yield* new Unauthenticated();
    }
    const forwarded = toObject(request);
    // Credentials stop here. The object only needs to know the session and
    // from when until when its login lasts.
    forwarded.headers.delete("cookie");
    forwarded.headers.set(SESSION_HEADER, session);
    forwarded.headers.set(LOGIN_START_HEADER, String(loginStartedAt));
    forwarded.headers.set(LOGIN_EXPIRY_HEADER, String(loginExpiresAt));
    const received = yield* Effect.promise(() =>
      exports.OwnerObject.getByName(owner).fetch(forwarded)
    );
    const answered = isSigned(received) ? received : otherVersion();
    if (answered.webSocket) {
      return answered;
    }
    const response = new Response(answered.body, answered);
    for (const cookie of cookies) {
      response.headers.append("set-cookie", cookie);
    }
    return response;
  });

  /**
   * The browser gives its access up. Data stops flowing before the login goes,
   * in case only one of them works.
   */
  const leave = Effect.fn("Worker.leave")(function* (request: Request) {
    const known = yield* identify(request).pipe(
      Effect.catchTag("Unauthenticated", () => Effect.undefined)
    );
    if (!known) {
      return;
    }
    const { accountEnded, owner, session } = known;
    if (!isOfOwner(request, owner)) {
      return yield* new Unauthenticated();
    }
    if (!accountEnded) {
      yield* Effect.promise(() =>
        exports.OwnerObject.getByName(owner).leave(session)
      );
    }
    yield* forgetBrowser(session);
  });

  const signOut = Effect.fn("Worker.signOut")(function* (request: Request) {
    yield* leave(request);
    const response = yield* Effect.promise(() => serveLogin(request));
    response.headers.append("set-cookie", DROP_CREDENTIAL);
    return response;
  });

  /**
   * Gives the browser its credential before it goes to Google, whose way back
   * is a link from another site and cannot carry it.
   */
  const startLogin = Effect.fn("Worker.startLogin")(function* (
    request: Request
  ) {
    yield* countAttempt(
      "sign-in",
      networkOf(request),
      env.LIMITS.address.signIns
    );
    const { cookie } = yield* credentialFor(request);
    const response = yield* Effect.promise(() => serveLogin(request));
    response.headers.append("set-cookie", cookie);
    return response;
  });

  const answer = (request: Request, pathname: string) => {
    if (request.method === "POST" && pathname === SIGN_OUT_PATH) {
      return signOut(request);
    }
    if (request.method === "POST" && pathname === START_PATH) {
      return startLogin(request);
    }
    if (pathname === WORK_PATH) {
      return serveWork(request);
    }
    return pathname.startsWith(LOGIN_PATH)
      ? Effect.promise(() => serveLogin(request))
      : forward(request);
  };

  const serveApi = Effect.fn("Worker.serveApi")(function* (request: Request) {
    const { pathname } = new URL(request.url);
    if (needsOrigin(request) && !isFromApp(request)) {
      return new Response("Forbidden", { status: 403 });
    }
    const response = yield* allow(
      env.ADDRESS_REQUESTS,
      networkOf(request),
      env.LIMITS.address.requests
    ).pipe(
      Effect.andThen(answer(request, pathname)),
      Effect.catchTag("TooManyAttempts", (error) =>
        Effect.succeed(
          pathname === RETURN_PATH
            ? new Response(null, {
                headers: {
                  location: `${SIGN_IN_PATH}?error=${TOO_MANY_REQUESTS}`,
                },
                status: 302,
              })
            : Response.json(encodeTooMany(error), { status: 429 })
        )
      ),
      Effect.catchTag("Unauthenticated", (error) =>
        Effect.succeed(
          Response.json(encodeUnauthenticated(error), { status: 401 })
        )
      )
    );
    if (!response.webSocket) {
      response.headers.set("cache-control", "no-store");
    }
    return response;
  });

  /** A file of the app, or its page for any other address. */
  const serveApp = async (request: Request, url: URL) => {
    const { headers, method } = request;
    const file = await env.ASSETS.fetch(request);
    return file.status === 404 && !url.pathname.startsWith("/assets/")
      ? env.ASSETS.fetch(new URL("/", url), { headers, method })
      : file;
  };

  const servePage = async (request: Request, url: URL) => {
    const page =
      sitePage(request) ??
      // Any other host is the public site, which has nothing else.
      (url.hostname === APP.hostname
        ? await serveApp(request, url)
        : new Response("Not found", { status: 404 }));
    const response = new Response(page.body, page);
    for (const [name, value] of Object.entries(PAGE_HEADERS)) {
      response.headers.set(name, value);
    }
    return response;
  };

  const handle = (request: Request) => {
    const url = new URL(request.url);
    if (APP.protocol === "https:" && url.protocol === "http:") {
      url.protocol = "https:";
      return Effect.succeed(
        new Response(null, { headers: { location: url.href }, status: 308 })
      );
    }
    return url.hostname === APP.hostname && url.pathname.startsWith("/api/")
      ? serveApi(request)
      : Effect.promise(() => servePage(request, url));
  };

  return {
    fetch: async (request) => {
      const response = await Effect.runPromise(
        handle(request).pipe(Effect.provide(CloudflareTracer.layer))
      );
      if (!response.webSocket) {
        // How a publication knows which of two versions answered.
        response.headers.set("x-pingo-commit", env.VERSION.tag);
      }
      return response;
    },
  } satisfies ExportedHandler;
};
