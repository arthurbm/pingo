import { env } from "cloudflare:workers";
import { ALLOW_PATH, SIGN_IN_PATH, WorkRequestId } from "@pingo/domain";
import { Schema } from "effect";
import { login, removeLeftovers } from "./login.ts";

export const LOGIN_PATH = "/api/auth/";
export const SIGN_OUT_PATH = `${LOGIN_PATH}sign-out`;
/** Where Google sends the person back. A page has to answer, never data. */
export const RETURN_PATH = `${LOGIN_PATH}callback/google`;
export const START_PATH = `${LOGIN_PATH}sign-in/social`;

/** Hands a request to Better Auth with a body of our own, never the caller's. */
const forward = (request: Request, body?: object) => {
  const headers = new Headers(request.headers);
  headers.delete("content-length");
  headers.set("content-type", "application/json");
  return login().handler(
    new Request(request.url, {
      body: body ? JSON.stringify(body) : null,
      headers,
      method: request.method,
    })
  );
};

const decodeStart = Schema.decodeUnknownOption(
  Schema.Struct({ request: WorkRequestId })
);

/** The request a signed-out phone scanned, to come back to after Google. */
const scannedRequest = async (request: Request) => {
  const body: unknown = await request.json().catch(() => undefined);
  const start = decodeStart(body);
  return start._tag === "Some" ? start.value.request : undefined;
};

/**
 * Everything served from Better Auth. A new version or plugin may add routes,
 * and they stay closed until they are listed here.
 */
const routes: Record<string, (request: Request) => Promise<Response>> = {
  "GET /callback/google": async (request) => {
    await removeLeftovers();
    return forward(request);
  },
  "GET /get-session": async (request) => {
    // Better Auth's own answer includes the session token.
    const { headers, response } = await login().api.getSession({
      headers: request.headers,
      returnHeaders: true,
    });
    return Response.json(response && { email: response.user.email }, {
      headers,
    });
  },
  "POST /sign-in/social": async (request) => {
    const id = await scannedRequest(request);
    return forward(request, {
      callbackURL: id ? `${ALLOW_PATH}/${id}` : "/",
      errorCallbackURL: id ? `${SIGN_IN_PATH}?request=${id}` : SIGN_IN_PATH,
      provider: "google",
    });
  },
  "POST /sign-out": (request) => forward(request, {}),
};

/** Answers a path under `LOGIN_PATH`. */
export const serveLogin = async (request: Request): Promise<Response> => {
  const { pathname } = new URL(request.url);
  const route =
    routes[`${request.method} ${pathname.slice(LOGIN_PATH.length - 1)}`];
  return route
    ? await route(request)
    : new Response("Not found", { status: 404 });
};

/** The one origin whose pages may act on a person's behalf. */
export const isFromApp = (request: Request) =>
  request.headers.get("origin") === env.APP_ORIGIN;
