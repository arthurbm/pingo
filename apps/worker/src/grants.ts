import { env } from "cloudflare:workers";
import { BrowserDescription } from "@pingo/domain";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import type { SqlError } from "effect/sql";
import { SqlClient } from "effect/sql";
import { earliest } from "./earliest.ts";
import { Session } from "./session.ts";

const HOUR = 60 * 60 * 1000;

const Row = Schema.Struct({
  collections: Schema.fromJsonString(Schema.Array(Schema.String)),
  expiresAt: Schema.Number,
  grantedAt: Schema.Number,
  lastUsedAt: Schema.Number,
  session: Session,
  ...BrowserDescription.fields,
});
/** What a **Restricted Session** may see, and until when. */
export type Grant = typeof Row.Type;
const decodeRows = Schema.decodeUnknownSync(Schema.Array(Row));
const decodeOwners = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ session: Session }))
);
const sessionsOf = (rows: unknown) =>
  decodeOwners(rows).map(({ session }) => session);
const encodeCollections = Schema.encodeSync(Row.fields.collections);

/**
 * Grants from before this are over, whatever they say. The operator sets it
 * after restoring a backup. See `workAccessSince` in apps/web/deployments.ts.
 */
const validSince = () => Date.parse(env.WORK_ACCESS_SINCE) || 0;

type Sql<A> = Effect.Effect<A, SqlError.SqlError>;

/**
 * The **Collections** each **Restricted Session** was given. The end of a grant
 * is absolute: nothing extends or widens it but another approval.
 *
 * Every read compares the time, so nothing depends on an alarm. An expired
 * grant only stays to tell its browser why it sees nothing.
 */
export class Grants extends Context.Service<
  Grants,
  {
    /** Those that are not over, the last used first. */
    readonly active: Sql<readonly Grant[]>;
    /** Removes a grant, expired or not. False if there was none. */
    readonly end: (session: Session) => Sql<boolean>;
    /** Removes all of them. Returns whose they were. */
    readonly endAll: Sql<readonly Session[]>;
    /** **Sessions** whose grant expired, or ended by `validSince`. */
    readonly expired: Sql<readonly Session[]>;
    readonly give: (
      session: Session,
      description: BrowserDescription,
      access: {
        readonly collections: readonly string[];
        readonly hours: number;
      }
    ) => Sql<void>;
    /** Leaves a grant with these **Collections** and as much time as it had. */
    readonly narrow: (
      session: Session,
      collections: readonly string[]
    ) => Sql<void>;
    /** When the next one expires. */
    readonly nextExpiry: Sql<number | undefined>;
    /** The grant of a **Session**, unless it is over. */
    readonly of: (session: Session) => Sql<Grant | undefined>;
  }
>()("pingo/Grants") {
  static readonly layer = Layer.effect(
    Grants,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const active = Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        return decodeRows(
          yield* sql`SELECT session, collections, expires_at AS expiresAt,
              granted_at AS grantedAt, name, system, last_used_at AS lastUsedAt
            FROM grants
            WHERE expires_at > ${now} AND granted_at >= ${validSince()}
            ORDER BY last_used_at DESC, session`
        );
      });
      return {
        active,
        end: (session) =>
          Effect.map(
            sql`DELETE FROM grants WHERE session = ${session} RETURNING 1`,
            (rows) => rows.length > 0
          ),
        endAll: Effect.map(
          sql`DELETE FROM grants RETURNING session`,
          sessionsOf
        ),
        expired: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          return sessionsOf(
            yield* sql`SELECT session FROM grants
              WHERE expires_at <= ${now} OR granted_at < ${validSince()}`
          );
        }),
        give: Effect.fn("Grants.give")(function* (
          session,
          { name, system },
          { collections, hours }
        ) {
          const now = yield* Clock.currentTimeMillis;
          yield* sql`INSERT OR REPLACE INTO grants
            (session, collections, granted_at, expires_at, name, system, last_used_at)
            VALUES (${session}, ${encodeCollections(collections)}, ${now},
              ${now + hours * HOUR}, ${name}, ${system}, ${now})`;
        }),
        narrow: (session, collections) =>
          Effect.asVoid(
            sql`UPDATE grants SET collections = ${encodeCollections(collections)}
              WHERE session = ${session}`
          ),
        nextExpiry: Effect.map(active, (grants) =>
          earliest(grants.map(({ expiresAt }) => expiresAt))
        ),
        of: (session) =>
          Effect.map(active, (grants) =>
            grants.find((grant) => grant.session === session)
          ),
      };
    })
  );
}
