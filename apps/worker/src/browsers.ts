import type { Arrival, BrowserAccess, BrowserStatus } from "@pingo/domain";
import {
  AccessNotAllowed,
  BrowserDescription,
  Unapproved,
  Unauthenticated,
} from "@pingo/domain";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import type { SqlError } from "effect/sql";
import { SqlClient } from "effect/sql";
import { Collections } from "./collections.ts";
import { Grants } from "./grants.ts";
import { isRestricted, Session } from "./session.ts";

const decodeBrowsers = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      arrivalsSeenAt: Schema.Number,
      id: Session,
      lastUsedAt: Schema.Number,
      trustedAt: Schema.Number,
      ...BrowserDescription.fields,
    })
  )
);
const decodeIds = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ id: Session }))
);
const decodeEnds = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ endedAt: Schema.Number, id: Session }))
);

const MINUTE = 60 * 1000;

/** A browser that lost its access. */
export interface EndedBrowser {
  readonly endedAt: number;
  readonly id: Session;
}

/** A browser with access, as the owner's list shows it. */
interface ListedBrowser {
  readonly access: BrowserAccess;
  readonly browser: BrowserDescription;
  readonly id: Session;
  readonly lastUsedAt: number;
}

/**
 * The browsers an owner has. A browser is known by the ID of its **Session**.
 * See `session.ts`.
 */
export class Browsers extends Context.Service<
  Browsers,
  {
    /** Who arrived that a personal browser was not told of, oldest first. */
    readonly arrivals: Effect.Effect<(browser: Session) => readonly Arrival[]>;
    /**
     * Ends the access of another browser. Returns the ones that lost it, which
     * still have open connections.
     */
    readonly end: (
      by: Session,
      browser: Session
    ) => Effect.Effect<readonly Session[], Unapproved>;
    /** Ends the access of every browser, this one included. */
    readonly endAll: (
      by: Session
    ) => Effect.Effect<readonly Session[], Unapproved | SqlError.SqlError>;
    /** Every browser that lost its access and may not know. */
    readonly ended: Effect.Effect<readonly EndedBrowser[]>;
    /** The same for all others. */
    readonly endOthers: (
      by: Session
    ) => Effect.Effect<readonly Session[], Unapproved>;
    /**
     * Makes this a personal browser of the owner. True if it was not one. The
     * login must be newer than every access the owner ended, or the one of a
     * lost device could be used to come back as another browser.
     */
    readonly enter: (
      browser: Session,
      description: BrowserDescription,
      loginStartedAt: number
    ) => Effect.Effect<boolean, Unapproved | Unauthenticated>;
    readonly isTrusted: (browser: Session) => Effect.Effect<boolean>;
    /** The browser itself gives up its access. It has nothing to hear later. */
    readonly leave: (browser: Session) => Effect.Effect<void>;
    /** Every browser with access, the last used first. */
    readonly list: (
      by: Session
    ) => Effect.Effect<readonly ListedBrowser[], Unapproved>;
    /** Only a personal browser decides about others. */
    readonly requireTrusted: (
      browser: Session
    ) => Effect.Effect<void, Unapproved>;
    /** Gives a work browser its **Restricted Session**, or another one. */
    readonly restrict: (
      by: Session,
      session: Session,
      description: BrowserDescription,
      access: Parameters<Grants["Service"]["give"]>[2]
    ) => Effect.Effect<void, AccessNotAllowed | Unapproved>;
    readonly seeArrivals: (
      by: Session,
      until: number
    ) => Effect.Effect<void, Unapproved>;
    /** The **Restricted Sessions** that see a **Collection**. */
    readonly seeing: (
      collection: string
    ) => Effect.Effect<readonly Session[], SqlError.SqlError>;
    readonly status: (
      browser: Session,
      loginStartedAt: number
    ) => Effect.Effect<BrowserStatus>;
    /** Records that a browser is in use, and what it now calls itself. */
    readonly used: (
      browser: Session,
      description?: BrowserDescription
    ) => Effect.Effect<void>;
    /**
     * Ends every access through a **Collection**. Returns the ones that saw
     * nothing else, which have no access left.
     */
    readonly withdraw: (
      collection: string
    ) => Effect.Effect<readonly Session[], SqlError.SqlError>;
  }
>()("pingo/Browsers") {
  static readonly layer = Layer.effect(
    Browsers,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const collections = yield* Collections;
      const grants = yield* Grants;

      const personal = Effect.map(
        sql`SELECT id, name, system, last_used_at AS lastUsedAt,
            trusted_at AS trustedAt, arrivals_seen_at AS arrivalsSeenAt
          FROM trusted_browsers ORDER BY trusted_at, id`,
        decodeBrowsers
      );
      const isTrusted = (browser: Session) =>
        Effect.map(
          sql`SELECT 1 FROM trusted_browsers WHERE id = ${browser}`,
          (rows) => rows.length > 0
        );
      const requireTrusted = Effect.fnUntraced(function* (browser: Session) {
        if (!(yield* isTrusted(browser))) {
          return yield* new Unapproved();
        }
      });

      /** Personal browsers stay here for good. See `enter`. */
      const ends = Effect.map(
        sql`SELECT id, ended_at AS endedAt FROM ended_browsers`,
        decodeEnds
      );
      /** Remembers who has to hear that their access was ended. */
      const recordEnd = Effect.fnUntraced(function* (ids: readonly Session[]) {
        const now = yield* Clock.currentTimeMillis;
        for (const id of ids) {
          yield* sql`INSERT OR REPLACE INTO ended_browsers (id, ended_at)
            VALUES (${id}, ${now})`;
        }
      });

      /** Ends every access but the one of `kept`. */
      const endAll = Effect.fn("Browsers.endAll")(function* (
        by: Session,
        kept?: Session
      ) {
        yield* requireTrusted(by);
        const trusted = decodeIds(
          yield* sql`DELETE FROM trusted_browsers WHERE id IS NOT ${kept ?? null}
            RETURNING id`
        );
        const ended = [
          ...trusted.map(({ id }) => id),
          ...(yield* grants.endAll),
        ];
        yield* recordEnd(ended);
        return ended;
      });

      /** The grants that show a **Collection**. */
      const showing = (collection: string) =>
        Effect.map(grants.active, (all) =>
          all.filter(({ collections: shared }) => shared.includes(collection))
        );

      return {
        arrivals: personal.pipe(
          Effect.map((all) => (browser: Session) => {
            const seenAt = all.find(({ id }) => id === browser)?.arrivalsSeenAt;
            return seenAt === undefined
              ? []
              : all
                  .filter(
                    ({ id, trustedAt }) => id !== browser && trustedAt > seenAt
                  )
                  .map(({ id, name, system, trustedAt }) => ({
                    arrivedAt: trustedAt,
                    browser: { name, system },
                    id,
                  }));
          }),
          Effect.orDie
        ),

        end: Effect.fn("Browsers.end")(
          function* (by, browser) {
            yield* requireTrusted(by);
            const trusted = yield* sql`DELETE FROM trusted_browsers
              WHERE id = ${browser} AND id <> ${by} RETURNING 1`;
            const ended =
              trusted.length > 0 || (yield* grants.end(browser))
                ? [browser]
                : [];
            yield* recordEnd(ended);
            return ended;
          },
          sql.withTransaction,
          Effect.catchTag("SqlError", Effect.die)
        ),

        endAll,

        ended: Effect.orDie(ends),

        endOthers: Effect.fn("Browsers.endOthers")(
          (by) => endAll(by, by),
          sql.withTransaction,
          Effect.catchTag("SqlError", Effect.die)
        ),

        enter: Effect.fn("Browsers.enter")(
          function* (browser, { name, system }, loginStartedAt) {
            if (isRestricted(browser)) {
              return yield* new Unapproved();
            }
            if (yield* isTrusted(browser)) {
              return false;
            }
            const isOld = (yield* ends).some(
              ({ endedAt, id }) =>
                !isRestricted(id) && endedAt >= loginStartedAt
            );
            if (isOld) {
              return yield* new Unauthenticated();
            }
            const now = yield* Clock.currentTimeMillis;
            // Whoever was here before is no news to it.
            yield* sql`INSERT INTO trusted_browsers
              (id, trusted_at, name, system, last_used_at, arrivals_seen_at)
              VALUES (${browser}, ${now}, ${name}, ${system}, ${now}, ${now})`;
            return true;
          },
          sql.withTransaction,
          Effect.catchTag("SqlError", Effect.die)
        ),

        isTrusted: (browser) => Effect.orDie(isTrusted(browser)),

        leave: Effect.fn("Browsers.leave")(
          function* (browser) {
            yield* sql`DELETE FROM trusted_browsers WHERE id = ${browser}`;
            yield* grants.end(browser);
          },
          sql.withTransaction,
          Effect.orDie
        ),

        list: Effect.fn("Browsers.list")(
          function* (by) {
            yield* requireTrusted(by);
            const trusted = (yield* personal).map(
              ({ id, lastUsedAt, name, system }) => ({
                access: { _tag: "Personal" as const },
                browser: { name, system },
                id,
                lastUsedAt,
              })
            );
            const restricted = (yield* grants.active).map(
              ({
                collections: shared,
                expiresAt,
                lastUsedAt,
                name,
                session,
                system,
              }) => ({
                access: {
                  _tag: "Restricted" as const,
                  collections: shared,
                  expiresAt,
                },
                browser: { name, system },
                id: session,
                lastUsedAt,
              })
            );
            return [...trusted, ...restricted].sort(
              (a, b) => b.lastUsedAt - a.lastUsedAt || a.id.localeCompare(b.id)
            );
          },
          Effect.catchTag("SqlError", Effect.die)
        ),

        requireTrusted: (browser) =>
          requireTrusted(browser).pipe(Effect.catchTag("SqlError", Effect.die)),

        restrict: Effect.fn("Browsers.restrict")(
          function* (by, session, description, access) {
            // Asked again in this transaction, because another browser may be
            // ending this very one.
            yield* requireTrusted(by);
            if (!(yield* collections.exist(access.collections))) {
              return yield* new AccessNotAllowed();
            }
            yield* grants.give(session, description, access);
            yield* sql`DELETE FROM ended_browsers WHERE id = ${session}`;
          },
          sql.withTransaction,
          Effect.catchTag("SqlError", Effect.die)
        ),

        seeArrivals: Effect.fn("Browsers.seeArrivals")(
          function* (by, until) {
            yield* requireTrusted(by);
            yield* sql`UPDATE trusted_browsers SET arrivals_seen_at = ${until}
              WHERE id = ${by} AND arrivals_seen_at < ${until}`;
          },
          Effect.catchTag("SqlError", Effect.die)
        ),

        seeing: (collection) =>
          Effect.map(showing(collection), (all) =>
            all.map(({ session }) => session)
          ),

        status: Effect.fn("Browsers.status")(function* (
          browser,
          loginStartedAt
        ): Effect.fn.Return<BrowserStatus, SqlError.SqlError> {
          if (yield* isTrusted(browser)) {
            return { _tag: "Trusted", recoveryCodeStored: true };
          }
          const grant = yield* grants.of(browser);
          if (grant) {
            return { _tag: "Restricted", expiresAt: grant.expiresAt };
          }
          if ((yield* grants.expired).includes(browser)) {
            return { _tag: "AccessExpired" };
          }
          // Who signed in after that is only somebody new.
          const wasEnded = (yield* ends).some(
            ({ endedAt, id }) => id === browser && endedAt >= loginStartedAt
          );
          return { _tag: wasEnded ? "Ended" : "New" };
        }, Effect.orDie),

        used: Effect.fn("Browsers.used")(function* (browser, description) {
          const table = isRestricted(browser) ? "grants" : "trusted_browsers";
          const id = sql(isRestricted(browser) ? "session" : "id");
          const now = yield* Clock.currentTimeMillis;
          // Every write counts against the daily quota, so one that would say
          // almost the same is left out.
          yield* description
            ? sql`UPDATE ${sql(table)} SET last_used_at = ${now},
                  name = ${description.name}, system = ${description.system}
                WHERE ${id} = ${browser} AND (last_used_at < ${now - MINUTE}
                  OR name IS NOT ${description.name}
                  OR system IS NOT ${description.system})`
            : sql`UPDATE ${sql(table)} SET last_used_at = ${now}
                WHERE ${id} = ${browser} AND last_used_at < ${now - MINUTE}`;
        }, Effect.orDie),

        withdraw: Effect.fn("Browsers.withdraw")(function* (collection) {
          const ended: Session[] = [];
          for (const { collections: shared, session } of yield* showing(
            collection
          )) {
            const left = shared.filter((id) => id !== collection);
            if (left.length > 0) {
              yield* grants.narrow(session, left);
            } else {
              yield* grants.end(session);
              ended.push(session);
            }
          }
          yield* recordEnd(ended);
          return ended;
        }, sql.withTransaction),
      };
    })
  );
}
