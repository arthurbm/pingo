import { Unauthenticated } from "@pingo/domain";
import { Effect } from "effect";
import { Cookies } from "effect/http";

/**
 * Tells the owner's object which **Session** a request belongs to. The Worker
 * always overwrites it, so a browser cannot choose its own.
 */
export const SESSION_HEADER = "x-pingo-session";

const DEV_OWNER_COOKIE = "pingo-dev-owner";

/**
 * Local identity: whoever the cookie names, `dev` without the cookie, nobody
 * when it is empty. The build removes this branch from every deployable Worker,
 * whatever its mode, and `pnpm deploy:dry-run` fails if it is still there.
 */
const developmentOwner = (request: Request): string | undefined => {
  const cookies = Cookies.parseHeader(request.headers.get("cookie") ?? "");
  return cookies[DEV_OWNER_COOKIE] ?? "dev";
};

/** Resolves whose data a request may reach, and through which **Session**. */
export const identify = Effect.fn("identify")(function* (request: Request) {
  const owner = __PINGO_DEV_SERVER__ ? developmentOwner(request) : undefined;
  if (!owner) {
    return yield* new Unauthenticated();
  }
  return { owner, session: "dev" };
});
