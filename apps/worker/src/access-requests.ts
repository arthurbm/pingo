import type {
  AccessChoice,
  AccessRequest,
  BrowserDescription,
  BrowserStatus,
  Unapproved,
} from "@pingo/domain";
import { AccessNotAllowed, RequestGone } from "@pingo/domain";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { Browsers } from "./browsers.ts";
import { Collections } from "./collections.ts";
import { Grants } from "./grants.ts";
import { isRestricted } from "./session.ts";

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
/** How long a trusted browser has to decide. */
const REQUEST_MILLIS = 10 * MINUTE;
/**
 * The most requests that wait at once. A login without the browser's cookie is
 * a new browser each time, so the oldest gives way instead of piling up.
 */
const MOST_WAITING = 5;

const Row = Schema.Struct({
  browser: Schema.String,
  expiresAt: Schema.Number,
  id: Schema.String,
  name: Schema.NullOr(Schema.String),
  number: Schema.String,
  refusedAt: Schema.NullOr(Schema.Number),
  requestedAt: Schema.Number,
  system: Schema.NullOr(Schema.String),
});
const decodeRows = Schema.decodeUnknownSync(Schema.Array(Row));

/** Two digits, unlike those of the other waiting requests. */
const newNumber = (taken: ReadonlySet<string>) => {
  const free = Array.from({ length: 90 }, (_, index) =>
    String(index + 10)
  ).filter((number) => !taken.has(number));
  const [random = 0] = crypto.getRandomValues(new Uint32Array(1));
  return free[random % free.length] ?? "10";
};

/**
 * Browsers that ask an owner for access, and what was decided. A request is
 * decided once: approving removes it, and a refused or expired one only stays
 * for a day to tell its browser.
 */
export class AccessRequests extends Context.Service<
  AccessRequests,
  {
    /**
     * Gives the waiting browser this access. Returns which one that was. With a
     * choice that is not allowed, the request goes on waiting.
     */
    readonly approve: (
      by: string,
      id: string,
      choice: AccessChoice
    ) => Effect.Effect<string, AccessNotAllowed | RequestGone | Unapproved>;
    /**
     * Returns the browsers whose requests gave way to this one, or `undefined`
     * when it needs no new request.
     */
    readonly ask: (
      browser: string,
      description: BrowserDescription
    ) => Effect.Effect<readonly string[] | undefined>;
    /** Browsers whose request ended without a decision. */
    readonly expired: Effect.Effect<readonly string[]>;
    /** When the next waiting request expires. */
    readonly nextExpiry: Effect.Effect<number | undefined>;
    /** Requests that await a decision, oldest first. */
    readonly pending: Effect.Effect<readonly AccessRequest[]>;
    /** Returns the browser that was refused. */
    readonly refuse: (
      by: string,
      id: string
    ) => Effect.Effect<string, RequestGone | Unapproved>;
    readonly status: (browser: string) => Effect.Effect<BrowserStatus>;
    /** Drops the request of a browser that signed out. */
    readonly withdraw: (browser: string) => Effect.Effect<void>;
  }
>()("pingo/AccessRequests") {
  static readonly layer = Layer.effect(
    AccessRequests,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const browsers = yield* Browsers;
      const collections = yield* Collections;
      const grants = yield* Grants;
      const columns = sql.literal(
        `browser, id, number, name, system, requested_at AS requestedAt,
        expires_at AS expiresAt, refused_at AS refusedAt`
      );

      const waiting = Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        return decodeRows(
          yield* sql`SELECT ${columns} FROM access_requests
            WHERE refused_at IS NULL AND expires_at > ${now}
            ORDER BY requested_at, id`
        );
      });

      return {
        approve: Effect.fn("AccessRequests.approve")(
          function* (by, id, choice) {
            yield* browsers.requireTrusted(by);
            const now = yield* Clock.currentTimeMillis;
            const [request] = decodeRows(
              yield* sql`DELETE FROM access_requests
                WHERE id = ${id} AND refused_at IS NULL AND expires_at > ${now}
                RETURNING ${columns}`
            );
            if (!request) {
              return yield* new RequestGone();
            }
            const { browser } = request;
            const wanted = choice._tag === "Restricted";
            if (isRestricted(browser) !== wanted) {
              return yield* new AccessNotAllowed();
            }
            if (choice._tag === "Personal") {
              yield* browsers.trust(browser, request);
              return browser;
            }
            if (!(yield* collections.exist(choice.collections))) {
              return yield* new AccessNotAllowed();
            }
            yield* browsers.restrict(browser, request, choice);
            return browser;
          },
          sql.withTransaction,
          Effect.catchTag("SqlError", Effect.die)
        ),

        ask: Effect.fn("AccessRequests.ask")(
          function* (browser, { name, system }) {
            const { _tag } = yield* browsers.status(browser);
            const requests = yield* waiting;
            if (
              _tag === "Trusted" ||
              _tag === "Restricted" ||
              _tag === "AwaitingActivation" ||
              requests.some((request) => request.browser === browser)
            ) {
              return;
            }
            // What is left of an expired one gives way to the new request.
            yield* grants.end(browser);
            const now = yield* Clock.currentTimeMillis;
            const givenWay = requests
              .slice(0, Math.max(0, requests.length - MOST_WAITING + 1))
              .map((request) => request.browser);
            for (const other of givenWay) {
              yield* sql`UPDATE access_requests SET expires_at = ${now}
                WHERE browser = ${other}`;
            }
            yield* sql`DELETE FROM access_requests
              WHERE browser = ${browser} OR expires_at < ${now - DAY}`;
            const number = newNumber(
              new Set(requests.map((request) => request.number))
            );
            yield* sql`INSERT INTO access_requests
              (browser, id, number, name, system, requested_at, expires_at)
              VALUES (${browser}, ${crypto.randomUUID()}, ${number}, ${name},
                ${system}, ${now}, ${now + REQUEST_MILLIS})`;
            return givenWay;
          },
          sql.withTransaction,
          Effect.catchTag("SqlError", Effect.die)
        ),

        expired: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          return decodeRows(
            yield* sql`SELECT ${columns} FROM access_requests
              WHERE refused_at IS NULL AND expires_at <= ${now}`
          ).map(({ browser }) => browser);
        }).pipe(Effect.orDie),

        nextExpiry: waiting.pipe(
          Effect.map((requests) =>
            requests.length === 0
              ? undefined
              : Math.min(...requests.map(({ expiresAt }) => expiresAt))
          ),
          Effect.orDie
        ),

        pending: waiting.pipe(
          Effect.map((requests) =>
            requests.map(
              ({ browser, id, name, number, requestedAt, system }) => ({
                browser: { name, system },
                id,
                number,
                requestedAt,
                restricted: isRestricted(browser),
              })
            )
          ),
          Effect.orDie
        ),

        refuse: Effect.fn("AccessRequests.refuse")(
          function* (by, id) {
            yield* browsers.requireTrusted(by);
            const now = yield* Clock.currentTimeMillis;
            const [request] = decodeRows(
              yield* sql`UPDATE access_requests SET refused_at = ${now}
                WHERE id = ${id} AND refused_at IS NULL AND expires_at > ${now}
                RETURNING ${columns}`
            );
            return request ? request.browser : yield* new RequestGone();
          },
          sql.withTransaction,
          Effect.catchTag("SqlError", Effect.die)
        ),

        status: Effect.fn("AccessRequests.status")(function* (browser) {
          const status = yield* browsers.status(browser);
          if (status._tag !== "NotAsked" && status._tag !== "Ended") {
            return status;
          }
          const [request] = decodeRows(
            yield* sql`SELECT ${columns} FROM access_requests
              WHERE browser = ${browser}`
          );
          if (!request) {
            return status;
          }
          if (request.refusedAt !== null) {
            return { _tag: "Refused" as const };
          }
          return request.expiresAt > (yield* Clock.currentTimeMillis)
            ? { _tag: "AwaitingApproval" as const, number: request.number }
            : { _tag: "Expired" as const };
        }, Effect.orDie),

        withdraw: (browser) =>
          Effect.orDie(
            Effect.asVoid(
              sql`DELETE FROM access_requests WHERE browser = ${browser}`
            )
          ),
      };
    })
  );
}
