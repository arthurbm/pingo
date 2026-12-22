import type { BrowserStatus } from "@pingo/domain";
import {
  AlreadyActivated,
  RecoveryCodeReplaced,
  Unapproved,
} from "@pingo/domain";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import type { SqlError } from "effect/sql";
import { SqlClient } from "effect/sql";
import { isRecoveryCode, issueRecoveryCode } from "./recovery-code.ts";

const decodeActivations = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      recoveryHash: Schema.String,
      recoverySalt: Schema.String,
      recoveryStoredAt: Schema.NullOr(Schema.Number),
    })
  )
);

/**
 * The browsers an owner trusts. A browser is known by the hash of its
 * credential, which is also the ID of its **Session**.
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
      browser: string
    ) => Effect.Effect<string, AlreadyActivated>;
    /** Records that the owner stored this code. It must be the latest one. */
    readonly confirmRecoveryCode: (
      browser: string,
      code: string
    ) => Effect.Effect<void, RecoveryCodeReplaced | Unapproved>;
    readonly isTrusted: (browser: string) => Effect.Effect<boolean>;
    readonly status: (browser: string) => Effect.Effect<BrowserStatus>;
  }
>()("pingo/Browsers") {
  static readonly layer = Layer.effect(
    Browsers,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;

      const activation = Effect.map(
        sql`SELECT recovery_hash AS recoveryHash, recovery_salt AS recoverySalt,
          recovery_stored_at AS recoveryStoredAt FROM activation`,
        (rows) => decodeActivations(rows)[0]
      );
      const isTrusted = (browser: string) =>
        Effect.map(
          sql`SELECT 1 FROM trusted_browsers WHERE id = ${browser}`,
          (rows) => rows.length > 0
        );

      return {
        activate: Effect.fn("Browsers.activate")(
          function* (browser) {
            // Hashing takes a while, so it happens before the decision is made.
            const { code, kept } = yield* issueRecoveryCode;
            const now = yield* Clock.currentTimeMillis;
            yield* Effect.gen(function* () {
              const past = yield* activation;
              if (!past) {
                yield* sql`INSERT INTO activation
                (id, activated_at, recovery_hash, recovery_salt)
                VALUES (1, ${now}, ${kept.hash}, ${kept.salt})`;
                yield* sql`INSERT INTO trusted_browsers (id, trusted_at)
                VALUES (${browser}, ${now})`;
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

        isTrusted: (browser) => Effect.orDie(isTrusted(browser)),

        status: Effect.fn("Browsers.status")(function* (
          browser
        ): Effect.fn.Return<BrowserStatus, SqlError.SqlError> {
          const past = yield* activation;
          if (!past) {
            return { _tag: "AwaitingActivation" };
          }
          return (yield* isTrusted(browser))
            ? {
                _tag: "Trusted",
                recoveryCodeStored: past.recoveryStoredAt !== null,
              }
            : { _tag: "AwaitingApproval" };
        }, Effect.orDie),
      };
    })
  );
}
