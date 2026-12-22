import type { Unapproved } from "@pingo/domain";
import { Clock, Context, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";
import { forgetOwner } from "./browser-owners.ts";
import { Browsers } from "./browsers.ts";
import { LiveSockets } from "./live-sockets.ts";
import type { Session } from "./session.ts";
import { isRestricted } from "./session.ts";

/** How long until the alarm goes on with a deletion that stopped halfway. */
const RETRY_MILLIS = 60_000;

/**
 * Deletes the whole account of this owner, in an order that is safe to stop at
 * any point:
 *
 * 1. Here, in one transaction, every browser loses its access and the object
 *    remembers that it is leaving. Nobody reaches a **Note** from then on.
 * 2. In D1, in one transaction, the identity goes and every browser is left a
 *    sign that the account ended. The next sign-in with the same Google account
 *    is a new person with another object.
 * 3. This object erases everything it has.
 *
 * Whatever stopped goes on with the next alarm or request, and repeating a step
 * changes nothing.
 */
export class Departure extends Context.Service<
  Departure,
  {
    /** Goes on with a deletion, if there is one. Says how far it is. */
    readonly settle: Effect.Effect<"gone" | "leaving" | "staying">;
    /** The first step. What follows cannot be undone. */
    readonly start: (by: Session) => Effect.Effect<void, Unapproved>;
  }
>()("pingo/Departure") {
  static readonly layer = (state: DurableObjectState) =>
    Layer.effect(
      Departure,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient;
        const browsers = yield* Browsers;
        const live = yield* LiveSockets;
        const owner = state.id.name ?? "";
        const left = yield* sql`SELECT 1 FROM departure`;
        let stage: "gone" | "leaving" | "staying" =
          left.length > 0 ? "leaving" : "staying";

        const finish = Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          // Set before anything can fail, and `deleteAll` takes it away.
          yield* Effect.promise(() =>
            state.storage.setAlarm(now + RETRY_MILLIS)
          );
          const ended = yield* browsers.ended;
          yield* forgetOwner(
            owner,
            ended.map(({ id }) => id).filter((id) => !isRestricted(id))
          );
          yield* Effect.promise(() => state.storage.deleteAll());
          stage = "gone";
        }).pipe(
          Effect.catchCause((cause) =>
            Effect.logError("The deletion of an account goes on later", cause)
          )
        );

        return {
          settle: Effect.gen(function* () {
            if (stage === "leaving") {
              yield* finish;
            }
            return stage;
          }),
          start: Effect.fn("Departure.start")(function* (by) {
            const ended = yield* Effect.gen(function* () {
              yield* sql`INSERT OR IGNORE INTO departure (id) VALUES (1)`;
              return yield* browsers.endAll(by);
            }).pipe(
              sql.withTransaction,
              Effect.catchTag("SqlError", Effect.die)
            );
            stage = "leaving";
            yield* live.close(ended);
          }),
        };
      })
    );
}
