import { exports } from "cloudflare:workers";
import { Clock, Effect } from "effect";
import { Cookies } from "effect/http";
import type { Identify } from "../identity.ts";
import { knownBrowser } from "../identity.ts";
import { OwnerObject as DeployedOwnerObject } from "../owner-object.ts";
import { Session } from "../session.ts";
import { makeWorker } from "../worker.ts";

/**
 * The Worker plus a development identity: the cookie `pingo-dev-owner=<name>`
 * acts as that owner's trusted browser. Without it, sign-in works as deployed.
 *
 * Nothing in the deployed code refers to this folder. Only the local server and
 * the tests start here, and a build that reaches it fails. See vite.config.ts.
 */
const OWNER_COOKIE = "pingo-dev-owner";
const SESSION = Session.make("development");
const LOGIN_MILLIS = 24 * 60 * 60 * 1000;

export class OwnerObject extends DeployedOwnerObject {
  /** Leaves the owner as if this browser had entered. */
  trustDevelopment(): void {
    const { sql } = this.ctx.storage;
    sql.exec(
      "INSERT OR IGNORE INTO trusted_browsers (id, trusted_at) VALUES (?, 0)",
      SESSION
    );
  }
}

const identify: Identify = Effect.fn("dev.identify")(function* (request) {
  const cookies = Cookies.parseHeader(request.headers.get("cookie") ?? "");
  const owner = cookies[OWNER_COOKIE];
  if (!owner) {
    return yield* knownBrowser(request);
  }
  const object = exports.OwnerObject.getByName(
    owner
  ) as unknown as DurableObjectStub<OwnerObject>;
  yield* Effect.promise(() => object.trustDevelopment());
  const now = yield* Clock.currentTimeMillis;
  return {
    cookies: [],
    loginExpiresAt: now + LOGIN_MILLIS,
    loginStartedAt: now,
    owner,
    session: SESSION,
  };
});

export default makeWorker(identify);
