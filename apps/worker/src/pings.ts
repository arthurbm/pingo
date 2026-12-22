import { Pings } from "@pingo/domain";
import { Context, Effect, Layer, Schema } from "effect";
import type { SqlError } from "effect/sql";
import { SqlClient } from "effect/sql";

const decodeRows = Schema.decodeUnknownSync(Schema.Array(Pings));

/** The owner's persisted pings. */
export class PingStore extends Context.Service<
  PingStore,
  {
    readonly read: Effect.Effect<Pings, SqlError.SqlError>;
    readonly record: Effect.Effect<Pings, SqlError.SqlError>;
  }
>()("pingo/PingStore") {
  static readonly layer = Layer.effect(
    PingStore,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const first = (rows: readonly unknown[]) =>
        decodeRows(rows)[0] ?? { count: 0 };
      return {
        read: Effect.map(sql`SELECT count FROM pings`, first),
        record: Effect.map(
          sql`INSERT INTO pings (id, count) VALUES (1, 1)
              ON CONFLICT (id) DO UPDATE SET count = count + 1
              RETURNING count`,
          first
        ),
      };
    })
  );
}
