import type { BrowserAccess, BrowserStatus } from "@pingo/domain";
import {
  AlreadyActivated,
  BrowserDescription,
  RecoveryCodeRefused,
  RecoveryCodeReplaced,
  TooManyAttempts,
  Unapproved,
} from "@pingo/domain";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import type { SqlError } from "effect/sql";
import { SqlClient } from "effect/sql";
import { Grants } from "./grants.ts";
import { isRecoveryCode, issueRecoveryCode } from "./recovery-code.ts";
import { isRestricted, Session } from "./session.ts";

const decodeActivations = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      recoveryHash: Schema.String,
      recoverySalt: Schema.String,
      recoveryStoredAt: Schema.NullOr(Schema.Number),
    })
  )
);

const decodeBrowsers = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      id: Session,
      lastUsedAt: Schema.Number,
      ...BrowserDescription.fields,
    })
  )
);
const decodeIds = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ id: Session }))
);

/**
 * How many recovery codes an owner may try in this long. Nobody can guess 125
 * bits, so this only bounds the work of checking them.
 */
const RECOVERY_TRIES = 5;
const RECOVERY_TRIES_MILLIS = 15 * 60 * 1000;

/** A browser with access, as the owner's list shows it. */
interface ListedBrowser {
  readonly access: BrowserAccess;
  readonly browser: BrowserDescription;
  readonly id: Session;
  readonly lastUsedAt: number;
}

/**
 * The browsers an owner let in. A browser is known by the ID of its
 * **Session**. See `sessionOf`.
 */
export class Browsers extends Context.Service<
  Browsers,
  {
    /**
     * Trusts the owner's first browser and issues the recovery code. It happens
     * once per owner, even if every browser is later lost. That same browser
     * may repeat it until the code is stored, in case the answer never arrived.
     */
    readonly activate: (
      browser: Session,
      description: BrowserDescription
    ) => Effect.Effect<string, AlreadyActivated>;
    /** Records that the owner stored this code. It must be the latest one. */
    readonly confirmRecoveryCode: (
      browser: Session,
      code: string
    ) => Effect.Effect<void, RecoveryCodeReplaced | Unapproved>;
    /**
     * Ends the access of another browser. Returns the ones that lost it, which
     * still have open connections.
     */
    readonly end: (
      by: Session,
      browser: Session
    ) => Effect.Effect<readonly Session[], Unapproved>;
    /** The same for all others, and refuses every waiting request. */
    readonly endOthers: (
      by: Session
    ) => Effect.Effect<readonly Session[], Unapproved>;
    readonly isTrusted: (browser: Session) => Effect.Effect<boolean>;
    /** Every browser with access, the last used first. */
    readonly list: (
      by: Session
    ) => Effect.Effect<readonly ListedBrowser[], Unapproved>;
    /**
     * Trusts this browser because it has the recovery code, and nothing else.
     * All other access ends and the code is replaced, in one step: of two
     * attempts with the same code, one fails.
     */
    readonly recover: (
      browser: Session,
      description: BrowserDescription,
      code: string
    ) => Effect.Effect<
      { readonly code: string; readonly ended: readonly Session[] },
      RecoveryCodeRefused | TooManyAttempts
    >;
    /**
     * Only a trusted browser decides about others. Ask in the transaction of
     * the decision, because another one may be ending this very browser.
     */
    readonly requireTrusted: (
      browser: Session
    ) => Effect.Effect<void, Unapproved>;
    /** Starts the **Restricted Session** of a browser that asked for one. */
    readonly restrict: (
      session: Session,
      description: BrowserDescription,
      access: Parameters<Grants["Service"]["give"]>[2]
    ) => Effect.Effect<void>;
    /** Where a browser stands, apart from its request. See `AccessRequests`. */
    readonly status: (browser: Session) => Effect.Effect<BrowserStatus>;
    readonly trust: (
      browser: Session,
      description: BrowserDescription
    ) => Effect.Effect<void>;
    /** Records that a browser is in use, and what it now calls itself. */
    readonly used: (
      browser: Session,
      description?: BrowserDescription
    ) => Effect.Effect<void>;
  }
>()("pingo/Browsers") {
  static readonly layer = Layer.effect(
    Browsers,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const grants = yield* Grants;

      const activation = Effect.map(
        sql`SELECT recovery_hash AS recoveryHash, recovery_salt AS recoverySalt,
          recovery_stored_at AS recoveryStoredAt FROM activation`,
        (rows) => decodeActivations(rows)[0]
      );
      const isTrusted = (browser: Session) =>
        Effect.map(
          sql`SELECT 1 FROM trusted_browsers WHERE id = ${browser}`,
          (rows) => rows.length > 0
        );

      const wasEnded = (browser: Session) =>
        Effect.map(
          sql`SELECT 1 FROM ended_browsers WHERE id = ${browser}`,
          (rows) => rows.length > 0
        );

      const trust = Effect.fnUntraced(function* (
        browser: Session,
        { name, system }: BrowserDescription
      ) {
        if (isRestricted(browser)) {
          // Refused long before this. An email PIN never gets here.
          return yield* Effect.die("A Restricted Session cannot be trusted");
        }
        const now = yield* Clock.currentTimeMillis;
        yield* sql`INSERT OR REPLACE INTO trusted_browsers
          (id, trusted_at, name, system, last_used_at)
          VALUES (${browser}, ${now}, ${name}, ${system}, ${now})`;
        yield* sql`DELETE FROM ended_browsers WHERE id = ${browser}`;
      });

      /** Remembers who has to hear that their access was ended. */
      const recordEnd = Effect.fnUntraced(function* (ids: readonly Session[]) {
        const now = yield* Clock.currentTimeMillis;
        for (const id of ids) {
          yield* sql`INSERT OR REPLACE INTO ended_browsers (id, ended_at)
            VALUES (${id}, ${now})`;
        }
      });

      /** Leaves this browser alone. Returns everyone who lost something. */
      const endAllExcept = Effect.fnUntraced(function* (browser: Session) {
        const now = yield* Clock.currentTimeMillis;
        const trusted = decodeIds(
          yield* sql`DELETE FROM trusted_browsers WHERE id <> ${browser}
            RETURNING id`
        );
        const ended = [
          ...trusted.map(({ id }) => id),
          ...(yield* grants.endAll),
        ];
        yield* recordEnd(ended);
        // Refused, not removed, or each would ask again by itself.
        const refused = decodeIds(
          yield* sql`UPDATE access_requests SET refused_at = ${now}
            WHERE browser <> ${browser} AND refused_at IS NULL
            RETURNING browser AS id`
        );
        return [...ended, ...refused.map(({ id }) => id)];
      });

      /** Counts a try before the slow check, so that many at once count too. */
      const countRecoveryTry = Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const since = now - RECOVERY_TRIES_MILLIS;
        yield* sql`UPDATE activation
          SET recovery_tries = 0, recovery_tries_since = ${now}
          WHERE recovery_tries_since <= ${since}`;
        const counted = yield* sql`UPDATE activation
          SET recovery_tries = recovery_tries + 1
          WHERE recovery_tries < ${RECOVERY_TRIES} RETURNING 1`;
        if (counted.length === 0) {
          return yield* new TooManyAttempts();
        }
      }).pipe(sql.withTransaction);

      const requireTrusted = Effect.fnUntraced(function* (browser: Session) {
        if (!(yield* isTrusted(browser))) {
          return yield* new Unapproved();
        }
      });

      return {
        activate: Effect.fn("Browsers.activate")(
          function* (browser, description) {
            // Hashing takes a while, so it happens before the decision is made.
            const { code, kept } = yield* issueRecoveryCode;
            const now = yield* Clock.currentTimeMillis;
            yield* Effect.gen(function* () {
              const past = yield* activation;
              if (!past) {
                yield* sql`INSERT INTO activation
                (id, activated_at, recovery_hash, recovery_salt)
                VALUES (1, ${now}, ${kept.hash}, ${kept.salt})`;
                yield* trust(browser, description);
                return;
              }
              if (
                past.recoveryStoredAt !== null ||
                !(yield* isTrusted(browser))
              ) {
                return yield* new AlreadyActivated();
              }
              yield* sql`UPDATE activation SET
              recovery_hash = ${kept.hash}, recovery_salt = ${kept.salt}`;
            }).pipe(sql.withTransaction);
            return code;
          },
          Effect.catchTag("SqlError", Effect.die)
        ),

        confirmRecoveryCode: Effect.fn("Browsers.confirmRecoveryCode")(
          function* (browser, code) {
            const past = yield* activation;
            if (!(past && (yield* isTrusted(browser)))) {
              return yield* new Unapproved();
            }
            const matches = yield* isRecoveryCode(code, {
              hash: past.recoveryHash,
              salt: past.recoverySalt,
            });
            const now = yield* Clock.currentTimeMillis;
            const stored = matches
              ? yield* sql`UPDATE activation SET recovery_stored_at = ${now}
                  WHERE recovery_hash = ${past.recoveryHash} RETURNING 1`
              : [];
            if (stored.length === 0) {
              return yield* new RecoveryCodeReplaced();
            }
          },
          Effect.catchTag("SqlError", Effect.die)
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

        endOthers: Effect.fn("Browsers.endOthers")(
          function* (by) {
            yield* requireTrusted(by);
            return yield* endAllExcept(by);
          },
          sql.withTransaction,
          Effect.catchTag("SqlError", Effect.die)
        ),

        isTrusted: (browser) => Effect.orDie(isTrusted(browser)),

        list: Effect.fn("Browsers.list")(
          function* (by) {
            yield* requireTrusted(by);
            const trusted = decodeBrowsers(
              yield* sql`SELECT id, name, system, last_used_at AS lastUsedAt
                FROM trusted_browsers`
            ).map(({ id, lastUsedAt, name, system }) => ({
              access: { _tag: "Personal" as const },
              browser: { name, system },
              id,
              lastUsedAt,
            }));
            const restricted = (yield* grants.active).map(
              ({
                collections,
                expiresAt,
                lastUsedAt,
                name,
                session,
                system,
              }) => ({
                access: { _tag: "Restricted" as const, collections, expiresAt },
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

        recover: Effect.fn("Browsers.recover")(
          function* (browser, description, typed) {
            yield* countRecoveryTry;
            const past = yield* activation;
            const matches =
              past !== undefined &&
              (yield* isRecoveryCode(typed, {
                hash: past.recoveryHash,
                salt: past.recoverySalt,
              }));
            if (!matches) {
              return yield* new RecoveryCodeRefused();
            }
            const { code, kept } = yield* issueRecoveryCode;
            return yield* Effect.gen(function* () {
              // The activation itself stays, so that it never happens again.
              const replaced = yield* sql`UPDATE activation SET
                recovery_hash = ${kept.hash}, recovery_salt = ${kept.salt},
                recovery_stored_at = NULL, recovery_tries = 0
                WHERE recovery_hash = ${past.recoveryHash} RETURNING 1`;
              if (replaced.length === 0) {
                return yield* new RecoveryCodeRefused();
              }
              const ended = yield* endAllExcept(browser);
              yield* sql`DELETE FROM access_requests
                WHERE browser = ${browser}`;
              yield* trust(browser, description);
              return { code, ended };
            }).pipe(sql.withTransaction);
          },
          Effect.catchTag("SqlError", Effect.die)
        ),

        requireTrusted: (browser) =>
          requireTrusted(browser).pipe(Effect.catchTag("SqlError", Effect.die)),

        restrict: Effect.fn("Browsers.restrict")(function* (
          session,
          description,
          access
        ) {
          yield* grants.give(session, description, access);
          yield* sql`DELETE FROM ended_browsers WHERE id = ${session}`;
        }, Effect.orDie),

        status: Effect.fn("Browsers.status")(function* (
          browser
        ): Effect.fn.Return<BrowserStatus, SqlError.SqlError> {
          if (isRestricted(browser)) {
            const grant = yield* grants.of(browser);
            if (grant) {
              return { _tag: "Restricted", expiresAt: grant.expiresAt };
            }
            if ((yield* grants.expired).includes(browser)) {
              return { _tag: "AccessExpired" };
            }
            return { _tag: (yield* wasEnded(browser)) ? "Ended" : "NotAsked" };
          }
          const past = yield* activation;
          if (!past) {
            return { _tag: "AwaitingActivation" };
          }
          if (yield* isTrusted(browser)) {
            return {
              _tag: "Trusted",
              recoveryCodeStored: past.recoveryStoredAt !== null,
            };
          }
          return { _tag: (yield* wasEnded(browser)) ? "Ended" : "NotAsked" };
        }, Effect.orDie),

        trust: (browser, description) =>
          Effect.orDie(trust(browser, description)),

        used: Effect.fn("Browsers.used")(function* (browser, description) {
          yield* grants.used(browser, description);
          const now = yield* Clock.currentTimeMillis;
          yield* sql`UPDATE trusted_browsers SET last_used_at = ${now}
            WHERE id = ${browser}`;
          if (description) {
            const { name, system } = description;
            yield* sql`UPDATE trusted_browsers
              SET name = ${name}, system = ${system} WHERE id = ${browser}`;
          }
        }, Effect.orDie),
      };
    })
  );
}
