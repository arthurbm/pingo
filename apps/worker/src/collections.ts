import { env } from "cloudflare:workers";
import type { NewCollection } from "@pingo/domain";
import { Collection, CollectionsFull } from "@pingo/domain";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import type { SqlError } from "effect/sql";
import { SqlClient } from "effect/sql";
import type { NoteAccess } from "./access.ts";
import { Grants } from "./grants.ts";

const { sharedUntil: _, ...stored } = Collection.fields;
const decodeRows = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct(stored))
);

/** The owner's **Collections**, seen through what a **Session** may access. */
export class Collections extends Context.Service<
  Collections,
  {
    /** False when it already exists, as after a retry. */
    readonly create: (
      id: string,
      collection: NewCollection
    ) => Effect.Effect<boolean, CollectionsFull | SqlError.SqlError>;
    readonly exist: (
      ids: readonly string[]
    ) => Effect.Effect<boolean, SqlError.SqlError>;
    /** Reads them once, to tell each **Session** what it may know. */
    readonly seenBy: Effect.Effect<
      (access: NoteAccess) => readonly Collection[],
      SqlError.SqlError
    >;
  }
>()("pingo/Collections") {
  static readonly layer = Layer.effect(
    Collections,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const grants = yield* Grants;
      return {
        create: Effect.fn("Collections.create")(function* (
          id,
          { color, icon, name }
        ) {
          const now = yield* Clock.currentTimeMillis;
          const known = yield* sql`SELECT id FROM collections`;
          if (known.some((collection) => collection.id === id)) {
            return false;
          }
          if (known.length >= env.LIMITS.person.collections) {
            return yield* new CollectionsFull();
          }
          yield* sql`INSERT INTO collections (id, name, icon, color, created_at)
            VALUES (${id}, ${name}, ${icon}, ${color}, ${now})`;
          return true;
        }),
        exist: (ids) =>
          Effect.map(
            sql`SELECT id FROM collections WHERE ${sql.in("id", ids)}`,
            (rows) => rows.length === new Set(ids).size
          ),
        seenBy: Effect.gen(function* () {
          const rows = decodeRows(
            yield* sql`SELECT id, name, icon, color FROM collections
              ORDER BY created_at, id`
          );
          const active = yield* grants.active;
          const all = rows.map((row) => {
            const ends = active
              .filter(({ collections }) => collections.includes(row.id))
              .map(({ expiresAt }) => expiresAt);
            return {
              ...row,
              sharedUntil: ends.length === 0 ? null : Math.max(...ends),
            };
          });
          return (access) =>
            all.flatMap((collection) => access.collection(collection) ?? []);
        }),
      };
    })
  );
}
